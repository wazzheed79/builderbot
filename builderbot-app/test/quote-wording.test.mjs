import test from "node:test";
import assert from "node:assert/strict";
import { applyLabourAssumption } from "../lib/labour-assumption.mjs";
import { cleanBullet } from "../lib/tier-differences.mjs";

const said = (description, quantity, notes) =>
  applyLabourAssumption([{ type: "labor", description, quantity, unit: "hrs", rate: 40 }], notes)[0].description;

test("the days are said once on the labour line", () => {
  const want = "Painter and decorator labour (2 days counted as 16 hours)";
  for (const extra of ["(2 days for 1 painter)", "(2 days)", "(two days on site)", "(2 days x 1 person)"])
    assert.equal(said(`Painter and decorator labour ${extra}`, 16, "About two days on site"), want, extra);
  assert.equal(
    said("Decking labour (2 days for 2 people)", 32, "2 days for 2 of us"),
    "Decking labour (2 people × 2 days × 8 hours = 32 hours)"
  );
});

test("brackets that say something else are kept", () => {
  assert.match(said("Labour (3 days for 1 painter)", 16, "2 days labour"), /\(3 days for 1 painter\)/);
  assert.match(said("Labour (2 days for 2 painters)", 16, "2 days labour"), /\(2 days for 2 painters\)/);
  assert.match(said("Labour (walls and ceilings)", 16, "2 days labour"), /\(walls and ceilings\)/);
});

test("upgrade points speak to the customer", () => {
  for (const [from, to] of [
    ["Tradesperson to supply premium trade-grade paint instead of customer supplying paint", "We supply premium trade-grade paint instead of you supplying paint"],
    ["Contractor will fit a longer towel rail", "We fit a longer towel rail"],
    ["The decorator supplies all paint", "We supply all paint"],
    ["Painter and decorator time for a third coat", "Painter and decorator time for a third coat"],
    ["Walls painted in customer-supplied white emulsion", "Walls painted in customer-supplied white emulsion"],
  ]) {
    assert.equal(cleanBullet(from), to);
    assert.equal(cleanBullet(to), to);
  }
});
