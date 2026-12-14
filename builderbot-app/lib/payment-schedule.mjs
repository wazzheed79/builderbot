import { roundMoney } from "./quote-rules.mjs";
import { formatGbp } from "./quote-print.mjs";

/** Shown on the quote. Longer text is cut so a pasted note cannot fill the page. */
export const DEPOSIT_COVERS_MAX = 160;
export const STAGE_LABEL_MAX = 80;
export const STAGE_DUE_MAX = 120;
export const MAX_STAGE_PAYMENTS = 6;

/**
 * A percentage from 0 to 100, to two decimal places. Anything that is not a
 * number becomes 0.
 * @param {unknown} value
 */
export function clampPercent(value) {
  const n = typeof value === "string" ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.min(100, Math.max(0, n));
  return Math.round(clamped * 100) / 100;
}

/**
 * Whole numbers stay whole (20). A fraction keeps up to two places (12.5).
 * @param {unknown} value
 */
export function formatPercent(value) {
  const n = clampPercent(value);
  return Number.isInteger(n) ? String(n) : String(n);
}

/**
 * @param {unknown} value
 */
export function cleanDepositCovers(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DEPOSIT_COVERS_MAX);
}

/**
 * Keeps real stage rows. A blank row is dropped. Each percent is clamped.
 * @param {unknown} value
 * @returns {{ label: string, percent: number, due: string }[]}
 */
export function cleanStagePayments(value) {
  const list = Array.isArray(value) ? value : [];
  /** @type {{ label: string, percent: number, due: string }[]} */
  const stages = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = /** @type {Record<string, unknown>} */ (item);
    const label = String(row.label ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, STAGE_LABEL_MAX);
    const due = String(row.due ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, STAGE_DUE_MAX);
    const percent = clampPercent(row.percent);
    if (!label && !due && percent === 0) continue;
    stages.push({
      label: label || "Stage payment",
      percent,
      due,
    });
    if (stages.length >= MAX_STAGE_PAYMENTS) break;
  }
  return stages;
}

/**
 * Shrinks later stages so deposit + stages never passes 100.
 * @param {unknown} depositPercent
 * @param {unknown} stagePayments
 */
export function fitStages(depositPercent, stagePayments) {
  const deposit = clampPercent(depositPercent);
  let room = Math.round((100 - deposit) * 100) / 100;
  /** @type {{ label: string, percent: number, due: string }[]} */
  const fitted = [];
  for (const stage of cleanStagePayments(stagePayments)) {
    if (room <= 0) break;
    const percent = Math.min(stage.percent, room);
    const rounded = Math.round(percent * 100) / 100;
    if (rounded <= 0) break;
    fitted.push({ ...stage, percent: rounded });
    room = Math.round((room - rounded) * 100) / 100;
  }
  return fitted;
}

/**
 * @param {number} total
 * @param {number} depositPercent
 * @param {{ percent: number }[]} stages
 */
function moneyForPercents(total, depositPercent, stages) {
  const depositAmount = roundMoney((total * depositPercent) / 100);
  const rows = stages.map((stage) => ({
    ...stage,
    amount: roundMoney((total * stage.percent) / 100),
  }));
  const stageAmount = roundMoney(rows.reduce((sum, row) => sum + row.amount, 0));
  const stagePercent = roundMoney(stages.reduce((sum, stage) => sum + stage.percent, 0));
  const percentUsed = roundMoney(depositPercent + stagePercent);
  const overLimit = percentUsed > 100;
  const balancePercent = overLimit ? 0 : roundMoney(Math.max(0, 100 - percentUsed));
  let balanceAmount = overLimit ? 0 : roundMoney(total - depositAmount - stageAmount);
  if (balanceAmount < 0) balanceAmount = 0;
  if (!overLimit && balancePercent === 0) balanceAmount = 0;
  return {
    depositAmount,
    rows,
    stagePercent,
    percentUsed,
    overLimit,
    balancePercent,
    balanceAmount,
  };
}

/**
 * Amounts for the price on screen. Percents are clamped. overLimit is true
 * when the deposit and the stage percentages add up to more than 100. The
 * entered stages are not reduced here, so the editor can show the problem.
 * @param {{
 *   total?: unknown,
 *   depositPercent?: unknown,
 *   stagePayments?: unknown,
 *   depositCovers?: unknown,
 * }} [input]
 */
export function buildPaymentSchedule(input = {}) {
  const total = roundMoney(Math.max(0, Number(input.total) || 0));
  const depositPercent = clampPercent(input.depositPercent);
  const stages = cleanStagePayments(input.stagePayments);
  const covers = cleanDepositCovers(input.depositCovers);
  const money = moneyForPercents(total, depositPercent, stages);
  return {
    total,
    depositPercent,
    depositAmount: money.depositAmount,
    covers,
    stages: money.rows,
    stagePercent: money.stagePercent,
    balancePercent: money.balancePercent,
    balanceAmount: money.balanceAmount,
    percentUsed: money.percentUsed,
    overLimit: money.overLimit,
    hasStages: money.rows.length > 0,
  };
}

/**
 * The schedule a customer sees. If the stored percentages go over 100, later
 * stages are reduced so the amounts still add up to the quote.
 * @param {Parameters<typeof buildPaymentSchedule>[0]} [input]
 */
export function scheduleForCustomer(input = {}) {
  const schedule = buildPaymentSchedule(input);
  if (!schedule.overLimit) return schedule;
  return buildPaymentSchedule({
    ...input,
    stagePayments: fitStages(schedule.depositPercent, input.stagePayments),
  });
}

/**
 * What the customer pays to book the job. The percent is of the quote total,
 * so it is not read as the VAT rate on the line above.
 * With VAT: "Pay £204.00 to book (20% of total incl. VAT)"
 * Without VAT: "Pay £204.00 to book (20% of total)"
 * @param {unknown} amount
 * @param {unknown} percent
 * @param {unknown} [vatCharged]
 */
export function depositToBookText(amount, percent, vatCharged = false) {
  const pct = clampPercent(percent);
  const money = roundMoney(Math.max(0, Number(amount) || 0));
  if (pct <= 0 || money <= 0) return "Nothing to pay to book";
  const share = vatCharged
    ? `${formatPercent(pct)}% of total incl. VAT`
    : `${formatPercent(pct)}% of total`;
  return `Pay ${formatGbp(money)} to book (${share})`;
}

/**
 * Lines for the customer quote, the printout, and the accept box.
 * No stages keeps the booking line and the balance. A covers line is added
 * only when the trade wrote one. vatCharged only changes the booking words.
 * @param {ReturnType<typeof buildPaymentSchedule>} schedule
 * @param {{ vatCharged?: boolean }} [options]
 * @returns {{ text: string, bullet: boolean }[]}
 */
export function paymentScheduleLines(schedule, options = {}) {
  const booking = depositToBookText(
    schedule.depositAmount,
    schedule.depositPercent,
    Boolean(options.vatCharged)
  );
  if (!schedule.hasStages) {
    /** @type {{ text: string, bullet: boolean }[]} */
    const lines = [{ text: booking, bullet: true }];
    if (schedule.covers) lines.push({ text: `Covers: ${schedule.covers}`, bullet: true });
    lines.push({ text: "Remaining balance due upon completion of works.", bullet: true });
    return lines;
  }
  /** @type {{ text: string, bullet: boolean }[]} */
  const lines = [{ text: booking, bullet: false }];
  if (schedule.covers) lines.push({ text: `Covers: ${schedule.covers}`, bullet: false });
  for (const stage of schedule.stages) {
    const when = stage.due ? `, ${stage.due}` : "";
    lines.push({
      text: `${stage.label}: ${formatGbp(stage.amount)} (${formatPercent(stage.percent)}%)${when}`,
      bullet: false,
    });
  }
  if (schedule.balanceAmount > 0) {
    lines.push({
      text: `Balance ${formatGbp(schedule.balanceAmount)} (${formatPercent(schedule.balancePercent)}%) due on completion`,
      bullet: false,
    });
  }
  return lines;
}

/**
 * What a quote editor saves. Blank covers are left off. Stages are cleaned.
 * @param {unknown} draft
 */
export function paymentFieldsForSave(draft) {
  const source = draft && typeof draft === "object" ? /** @type {Record<string, unknown>} */ (draft) : {};
  const covers = cleanDepositCovers(source.depositCovers);
  return {
    depositCovers: covers || undefined,
    stagePayments: cleanStagePayments(source.stagePayments),
  };
}

/**
 * Reads the schedule back from a quote row (database names or the app's names).
 * @param {unknown} row
 */
export function paymentFieldsFromStored(row) {
  const source = row && typeof row === "object" ? row : {};
  const covers = cleanDepositCovers(source.depositCovers ?? source.deposit_covers);
  const stagePayments = cleanStagePayments(source.stagePayments ?? source.stage_payments);
  return {
    depositCovers: covers || undefined,
    stagePayments: stagePayments.length ? stagePayments : undefined,
  };
}
