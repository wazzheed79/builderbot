import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildPaymentSchedule,
  clampPercent,
  cleanDepositCovers,
  depositToBookText,
  cleanStagePayments,
  fitStages,
  paymentFieldsForSave,
  paymentFieldsFromStored,
  paymentScheduleLines,
  scheduleForCustomer,
} from "../lib/payment-schedule.mjs";
import { PaymentScheduleView } from "../lib/payment-schedule-view.mjs";
import { readWorkingDraft, toCloudDraftQuote, writeWorkingDraft } from "../lib/quote-autosave.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

test("percents clamp into 0 to 100", () => {
  assert.equal(clampPercent(20), 20);
  assert.equal(clampPercent("12.5"), 12.5);
  assert.equal(clampPercent(150), 100);
  assert.equal(clampPercent(-4), 0);
  assert.equal(clampPercent("nope"), 0);
  assert.equal(clampPercent(null), 0);
  assert.equal(clampPercent(Number.NaN), 0);
  assert.equal(clampPercent(20.556), 20.56);
});

test("deposit wording is trimmed and stage rows drop blanks", () => {
  assert.equal(cleanDepositCovers("  Materials   and first-week labour  "), "Materials and first-week labour");
  assert.equal(cleanDepositCovers("x".repeat(400)).length, 160);
  const stages = cleanStagePayments([
    { label: " First fix ", percent: 30, due: " When first fix is complete " },
    { label: "", percent: 0, due: "" },
    null,
    { label: "Second fix", percent: 150, due: "Later" },
    { label: "", percent: 0, due: "On plaster" },
  ]);
  assert.equal(stages.length, 3);
  assert.deepEqual(stages[0], { label: "First fix", percent: 30, due: "When first fix is complete" });
  assert.equal(stages[1].percent, 100);
  assert.equal(stages[2].label, "Stage payment");
  assert.equal(stages[2].due, "On plaster");
  assert.equal(cleanStagePayments(Array.from({ length: 10 }, (_, i) => ({ label: `S${i}`, percent: 1, due: "" }))).length, 6);
});

test("amounts come from the quote total and the leftover is the balance", () => {
  const schedule = buildPaymentSchedule({
    total: 1200,
    depositPercent: 20,
    depositCovers: "Materials and first-week labour",
    stagePayments: [{ label: "First fix", percent: 30, due: "When first fix is complete" }],
  });
  assert.equal(schedule.depositAmount, 240);
  assert.equal(schedule.stages[0].amount, 360);
  assert.equal(schedule.balancePercent, 50);
  assert.equal(schedule.balanceAmount, 600);
  assert.equal(schedule.overLimit, false);
  assert.equal(schedule.depositAmount + schedule.stages[0].amount + schedule.balanceAmount, 1200);

  const premium = buildPaymentSchedule({
    total: 1560,
    depositPercent: 20,
    stagePayments: [{ label: "First fix", percent: 30, due: "When first fix is complete" }],
  });
  assert.equal(premium.depositAmount, 312);
  assert.equal(premium.stages[0].amount, 468);
  assert.equal(premium.balanceAmount, 780);
});

test("deposit and stage percentages must not go over 100", () => {
  const over = buildPaymentSchedule({
    total: 1000,
    depositPercent: 50,
    stagePayments: [
      { label: "First fix", percent: 40, due: "When first fix is complete" },
      { label: "Second fix", percent: 30, due: "When second fix is complete" },
    ],
  });
  assert.equal(over.overLimit, true);
  assert.equal(over.percentUsed, 120);
  assert.equal(over.balanceAmount, 0);

  const fitted = scheduleForCustomer({
    total: 1000,
    depositPercent: 50,
    stagePayments: over.stages,
  });
  assert.equal(fitted.overLimit, false);
  assert.equal(fitted.stages[0].percent, 40);
  assert.equal(fitted.stages[1].percent, 10);
  assert.equal(fitted.depositAmount + fitted.stages.reduce((sum, stage) => sum + stage.amount, 0) + fitted.balanceAmount, 1000);
  assert.deepEqual(
    fitStages(80, [
      { label: "A", percent: 30, due: "Soon" },
      { label: "B", percent: 30, due: "Later" },
    ]).map((stage) => stage.percent),
    [20]
  );
});

test("no stages keeps today's deposit wording, and a covers line is optional", () => {
  const plain = buildPaymentSchedule({ total: 500, depositPercent: 20 });
  assert.deepEqual(
    paymentScheduleLines(plain).map((line) => line.text),
    [
      "Pay £100.00 to book (20% of total)",
      "Remaining balance due upon completion of works.",
    ]
  );
  assert.equal(plain.hasStages, false);
  const withCovers = paymentScheduleLines(
    buildPaymentSchedule({ total: 500, depositPercent: 20, depositCovers: "Materials" })
  );
  assert.equal(withCovers[1].text, "Covers: Materials");
  assert.equal(withCovers[2].text, "Remaining balance due upon completion of works.");
});

test("the booking line says the deposit is a share of the total, and names VAT only when VAT is charged", () => {
  const schedule = buildPaymentSchedule({ total: 1020, depositPercent: 20 });
  assert.equal(depositToBookText(204, 20, true), "Pay £204.00 to book (20% of total incl. VAT)");
  assert.equal(depositToBookText(204, 20, false), "Pay £204.00 to book (20% of total)");
  assert.equal(
    paymentScheduleLines(schedule, { vatCharged: true })[0].text,
    "Pay £204.00 to book (20% of total incl. VAT)"
  );
  assert.equal(paymentScheduleLines(buildPaymentSchedule({ total: 500, depositPercent: 0 }))[0].text, "Nothing to pay to book");
  const withVat = renderToStaticMarkup(
    createElement(PaymentScheduleView, { total: 1020, depositPercent: 20, vatCharged: true })
  );
  assert.match(withVat, /Pay £204\.00 to book \(20% of total incl\. VAT\)/);
  assert.doesNotMatch(withVat, /20% deposit/);
});

test("a full schedule names the deposit, what it covers, each stage, and the balance", () => {
  const lines = paymentScheduleLines(
    buildPaymentSchedule({
      total: 1000,
      depositPercent: 20,
      depositCovers: "Materials and first-week labour",
      stagePayments: [{ label: "First fix", percent: 30, due: "When first fix is complete" }],
    })
  ).map((line) => line.text);
  assert.deepEqual(lines, [
    "Pay £200.00 to book (20% of total)",
    "Covers: Materials and first-week labour",
    "First fix: £300.00 (30%), When first fix is complete",
    "Balance £500.00 (50%) due on completion",
  ]);
  const exact = buildPaymentSchedule({
    total: 1000,
    depositPercent: 40,
    stagePayments: [{ label: "First fix", percent: 60, due: "When first fix is complete" }],
  });
  assert.equal(exact.balanceAmount, 0);
  assert.equal(paymentScheduleLines(exact).some((line) => line.text.startsWith("Balance")), false);
});

test("the editor saves and loads the schedule from a quote row", () => {
  const saved = paymentFieldsForSave({
    depositCovers: "  Materials and first-week labour ",
    stagePayments: [
      { label: " First fix ", percent: 30, due: " When first fix is complete " },
      { label: " ", percent: 0, due: "" },
    ],
  });
  assert.equal(saved.depositCovers, "Materials and first-week labour");
  assert.equal(saved.stagePayments.length, 1);
  const fromDatabase = paymentFieldsFromStored({
    deposit_covers: saved.depositCovers,
    stage_payments: saved.stagePayments,
  });
  assert.equal(fromDatabase.depositCovers, saved.depositCovers);
  assert.deepEqual(fromDatabase.stagePayments, saved.stagePayments);
  const fromApp = paymentFieldsFromStored({
    depositCovers: saved.depositCovers,
    stagePayments: saved.stagePayments,
  });
  assert.deepEqual(fromApp, fromDatabase);
  assert.equal(paymentFieldsFromStored({ deposit_covers: null, stage_payments: [] }).depositCovers, undefined);
  assert.equal(paymentFieldsFromStored({}).stagePayments, undefined);
});

test("the schedule survives a refresh and goes up with the cloud draft", () => {
  const storage = memoryStorage();
  const stagePayments = [{ label: "First fix", percent: 30, due: "When first fix is complete" }];
  writeWorkingDraft(
    storage,
    {
      notesInput: "Rewire the kitchen",
      depositPercent: 20,
      depositCovers: "Materials and first-week labour",
      stagePayments,
    },
    "2026-12-02T09:00:00.000Z"
  );
  const again = readWorkingDraft(storage);
  assert.equal(again.depositCovers, "Materials and first-week labour");
  assert.equal(again.stagePayments[0].label, "First fix");
  assert.equal(again.stagePayments[0].percent, 30);
  const cloud = toCloudDraftQuote(
    {
      notesInput: "Rewire the kitchen",
      items: [{ quantity: 1, rate: 1000, description: "Rewire" }],
      depositPercent: 20,
      depositCovers: "Materials and first-week labour",
      stagePayments,
      cloudDraftId: "draft-abc",
      cloudDraftToken: "q_drafttoken123456",
    },
    "2026-12-02"
  );
  assert.equal(cloud.deposit, 200);
  assert.equal(cloud.depositCovers, "Materials and first-week labour");
  assert.equal(cloud.stagePayments[0].due, "When first fix is complete");
  const older = toCloudDraftQuote({ notesInput: "Rewire the kitchen", items: [] }, "2026-12-02");
  assert.equal(older.depositCovers, undefined);
  assert.deepEqual(older.stagePayments, []);
});

test("the customer page renders the schedule for the chosen price", () => {
  const html = renderToStaticMarkup(
    createElement(PaymentScheduleView, {
      total: 1300,
      depositPercent: 20,
      depositCovers: "Materials and first-week labour",
      stagePayments: [{ label: "First fix", percent: 30, due: "When first fix is complete" }],
      variant: "document",
    })
  );
  assert.match(html, /data-payment-schedule="document"/);
  assert.match(html, /Pay £260\.00 to book \(20% of total\)/);
  assert.match(html, /Covers: Materials and first-week labour/);
  assert.match(html, /First fix: £390\.00 \(30%\), When first fix is complete/);
  assert.match(html, /Balance £650\.00 \(50%\) due on completion/);

  const plain = renderToStaticMarkup(
    createElement(PaymentScheduleView, { total: 400, depositPercent: 25, variant: "document" })
  );
  assert.match(plain, /Payment &amp; Deposit Terms:/);
  assert.match(plain, /Pay £100\.00 to book \(25% of total\)/);
  assert.match(plain, /Remaining balance due upon completion of works\./);
  assert.doesNotMatch(plain, /Payment schedule/);
  assert.doesNotMatch(plain, /Covers:/);
});

test("the quote editor, settings, and customer page use the schedule", () => {
  const editor = read("app/quotes/QuotesClient.tsx");
  assert.match(editor, /To book the job/);
  assert.match(editor, /It is not the VAT rate/);
  assert.doesNotMatch(editor, /Deposit on Signing/);
  assert.match(editor, /id="deposit-covers"/);
  assert.match(editor, /Materials and first-week labour/);
  assert.match(editor, /Add a stage payment/);
  assert.match(editor, /When first fix is complete/);
  assert.match(editor, /depositCovers/);
  assert.match(editor, /stagePayments/);
  assert.match(editor, /overLimit/);

  const settings = read("app/settings/page.tsx");
  assert.match(settings, /id="default-deposit-covers"/);
  assert.match(settings, /defaultDepositCovers/);

  const page = read("app/q/[id]/CustomerQuoteClient.tsx");
  const hero = page.indexOf("<QuoteHero");
  const lines = page.indexOf("Itemised cost breakdown");
  const totals = page.indexOf("quote-totals");
  const schedule = page.indexOf("<PaymentSchedule", totals);
  const accept = page.indexOf(">Accept quote<");
  assert.ok(hero !== -1 && hero < lines, "the hero total stays above the lines");
  assert.ok(totals > lines && schedule > totals && schedule < accept, "the schedule sits with the totals, above Accept");
  assert.equal(page.match(/<PaymentSchedule/g)?.length, 3, "document, accept box, and accepted banner");
  assert.match(page, /variant="modal"/);
  assert.match(page, /variant="banner"/);
  assert.match(page, /total=\{shownTotal\}/);
  assert.match(page, /bg-emerald-700/);
  const heroFn = page.slice(page.indexOf("function QuoteHero"), page.indexOf("function formatIssuedDate"));
  assert.doesNotMatch(heroFn, /PaymentSchedule/);

  const client = read("lib/supabase.ts");
  assert.match(client, /deposit_covers:/);
  assert.match(client, /stage_payments:/);
  assert.match(client, /paymentFieldsFromStored/);
  const server = read("lib/supabase-server.ts");
  assert.match(server, /deposit_covers: raw\.depositCovers/);
  assert.match(server, /stage_payments: raw\.stagePayments/);
});

test("the migration adds the columns and both database functions return them", () => {
  const sql = read("supabase/migrations/20261202120000_quote_payment_schedule.sql");
  assert.match(sql, /ALTER TABLE public\.quotes ADD COLUMN IF NOT EXISTS deposit_covers TEXT;/);
  assert.match(sql, /ALTER TABLE public\.quotes ADD COLUMN IF NOT EXISTS stage_payments JSONB NOT NULL DEFAULT '\[\]'::jsonb;/);
  assert.match(sql, /ALTER TABLE public\.profiles ADD COLUMN IF NOT EXISTS default_deposit_covers TEXT;/);
  assert.match(sql, /quotes_stage_payments_array/);
  assert.match(sql, /jsonb_typeof\(stage_payments\) = 'array'/);
  assert.doesNotMatch(sql, /SET deposit_covers/);
  assert.doesNotMatch(sql, /UPDATE public\.quotes q/);
  assert.equal((sql.match(/'depositCovers', NULLIF\(btrim\(COALESCE\(v_quote\.deposit_covers, ''\)\), ''\)/g) || []).length, 2);
  assert.equal((sql.match(/'stagePayments', COALESCE\(v_quote\.stage_payments, '\[\]'::jsonb\)/g) || []).length, 2);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.get_public_quote\(/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.submit_public_quote_decision\(/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.get_public_quote\(TEXT\) TO anon, authenticated, service_role;/);
  assert.match(sql, /submit_public_quote_decision\(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT\) FROM anon;/);
  assert.match(sql, /submit_public_quote_decision\(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT\) TO service_role;/);
  assert.doesNotMatch(sql, /submit_public_quote_decision\(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT\) TO anon/);

  const schema = read("supabase/schema.sql");
  assert.match(schema, /deposit_covers TEXT/);
  assert.match(schema, /stage_payments JSONB NOT NULL DEFAULT '\[\]'::jsonb/);
  assert.match(schema, /default_deposit_covers TEXT/);
  assert.equal((schema.match(/'depositCovers', NULLIF\(btrim\(COALESCE\(v_quote\.deposit_covers, ''\)\), ''\)/g) || []).length, 2);
  assert.match(schema, /quotes_stage_payments_array/);
});
