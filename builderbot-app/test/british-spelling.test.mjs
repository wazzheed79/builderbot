import test from "node:test";
import assert from "node:assert/strict";
import { britishSpelling } from "../lib/british-spelling.mjs";
import { parseGeminiJson } from "../lib/gemini.mjs";
import { sanitizeGeneratedQuote } from "../lib/quote-ai.mjs";

test("American spellings become British, and capitals are kept", () => {
  for (const [from, to] of [
    ["Aluminum balusters instead of standard timber spindles", "Aluminium balusters instead of standard timber spindles"],
    ["ALUMINUM trim, multicolored", "ALUMINIUM trim, multicoloured"],
    ["Color-matched gray sealant", "Colour-matched grey sealant"],
    ["Labor and leveling", "Labour and levelling"],
    ["Mold-resistant paint, MDF molding", "Mould-resistant paint, MDF moulding"],
    ["Armored cable and fiberglass", "Armoured cable and fibreglass"],
    ["Joists at 400mm centers, centered on the wall", "Joists at 400mm centres, centred on the wall"],
    ["5 liters, 20 square meters, 3 meters", "5 litres, 20 square metres, 3 metres"],
    ["Vapor barrier and paneling", "Vapour barrier and panelling"],
  ]) assert.equal(britishSpelling(from), to);
});

test("British wording and other words are left alone", () => {
  for (const text of [
    "Aluminium, colour, grey, labour, levelled, centre, fibre, mould",
    "Move the gas meter and fit a smart meter",
    "Laboratory sink, collaborate, decolorant, greyhound",
    "20 m², 3 hrs, £45/hr, 2 people × 2 days × 8 hours = 32 hours",
  ]) assert.equal(britishSpelling(text), text);
});

test("an AI reply is put right everywhere, and the line type still works", () => {
  const reply = parseGeminiJson(
    JSON.stringify({
      title: "Gray decking",
      scopeOfWork: "Fit aluminum balusters.",
      items: [{ type: "labor", description: "Skilled labor", quantity: 32, unit: "hrs", rate: 45 }],
      tierUpgrades: { better: [{ text: "Aluminum balusters", type: "labor", rate: 25 }] },
    })
  );
  assert.equal(reply.items[0].type, "labor");
  assert.equal(reply.items[0].quantity, 32);
  assert.equal(reply.tierUpgrades.better[0].text, "Aluminium balusters");
  assert.equal(reply.tierUpgrades.better[0].type, "labor");
  const quote = sanitizeGeneratedQuote(reply, {});
  assert.equal(quote.title, "Grey decking");
  assert.equal(quote.scopeOfWork, "Fit aluminium balusters.");
  assert.equal(quote.items[0].type, "labor");
  assert.equal(quote.items[0].description, "Skilled labour");
});
