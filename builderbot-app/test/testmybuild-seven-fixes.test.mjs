import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { estimateTradeJob } from "../lib/trade-estimator.mjs";
import {
  applyLabourAssumption,
  labourAssumptionFromItems,
  labourAssumptionFromQuote,
  statedLabourDays,
} from "../lib/labour-assumption.mjs";
import { isFirstShare, statusAfterIssue, statusAfterShare } from "../lib/quote-share-status.mjs";
import { EMAIL_APP_MISSING, emailAppDidNotOpen } from "../lib/open-email.mjs";
import { changeAlreadyCovered } from "../lib/tier-differences.mjs";

const radiatorNotes =
  "replace two radiators in living room and hallway, drain down system, supply two new double panel radiators and TRVs, flush and test, 1 day labour";

test("issuing a quote keeps it as a draft until it is shared", () => {
  assert.equal(statusAfterIssue(undefined), "Draft");
  assert.equal(statusAfterIssue("Draft"), "Draft");
  assert.equal(statusAfterIssue("Sent"), "Sent");
  assert.equal(statusAfterShare("Draft"), "Sent");
  assert.equal(statusAfterShare("Viewed"), "Viewed");
  assert.equal(isFirstShare("Draft", "Sent"), true);
  assert.equal(isFirstShare("Sent", "Sent"), false);
});

test("1 day labour is shown as 8 hours on the quote", () => {
  assert.equal(statedLabourDays(radiatorNotes), 1);
  const estimate = estimateTradeJob(radiatorNotes, "Plumbing");
  const labour = estimate.items.find((item) => item.type === "labor");
  assert.equal(labour.quantity, 8);
  assert.equal(labour.unit, "hrs");
  assert.match(labour.description, /1 day counted as 8 hours/);
  const note = labourAssumptionFromQuote(radiatorNotes, estimate.items);
  assert.match(note, /1 day labour is counted as 8 hours/);
  assert.match(note, /£/);
  assert.match(labourAssumptionFromItems(estimate.items), /counted as 8 hours/);

  const tagged = applyLabourAssumption(
    [{ type: "labor", description: "Plumbing labour", quantity: 8, unit: "hrs", rate: 50 }],
    "1 day labour"
  );
  assert.match(tagged[0].description, /1 day counted as 8 hours/);
  assert.match(labourAssumptionFromItems(tagged), /£50\/hr/);
});

test("hours already named in the notes are not rewritten as a day assumption", () => {
  assert.equal(statedLabourDays("replace trap, 2 hours labour"), null);
  const items = applyLabourAssumption(
    [{ type: "labor", description: "Labour", quantity: 2, unit: "hrs", rate: 50 }],
    "replace trap, 2 hours labour"
  );
  assert.equal(items[0].description, "Labour");
});

test("a Better bullet that names a priced TRV or inhibitor is treated as already covered", () => {
  const covered = "TRV & lockshield valve set\nCentral heating inhibitor";
  assert.equal(changeAlreadyCovered("Thermostatic valves, not plain on-off valves", covered), true);
  assert.equal(changeAlreadyCovered("Inhibitor added when the system is refilled", covered), true);
  assert.equal(changeAlreadyCovered("The pipe tails to the radiator tidied and clipped", covered), false);
});

test("a missing email app is reported instead of opening a blank tab", () => {
  assert.equal(emailAppDidNotOpen({}), true);
  assert.equal(emailAppDidNotOpen({ blurred: true }), false);
  assert.equal(emailAppDidNotOpen({ hidden: true }), false);
  assert.match(EMAIL_APP_MISSING, /No email app opened/);
  const quotes = readFileSync(new URL("../app/quotes/QuotesClient.tsx", import.meta.url), "utf8");
  assert.match(quotes, /statusAfterIssue/);
  assert.match(quotes, /taking too long/);
  assert.match(quotes, /EMAIL_APP_MISSING/);
});

test("the sign-in page shows the code box as soon as the email is sent", () => {
  const login = readFileSync(new URL("../app/login/page.tsx", import.meta.url), "utf8");
  assert.match(login, /codeSent \?/);
  assert.match(login, /id="email-code"/);
  assert.doesNotMatch(login, /showCode/);
  assert.match(login, /\/auth\/confirm|button signs you in on this phone/);
});
