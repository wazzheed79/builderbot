import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { applySettingsLabourRates } from "@/lib/price-memory.mjs";
import { TIER_UPGRADES_PROMPT, sanitizeTierUpgrades, tierUpgradesSchema } from "@/lib/tier-upgrades.mjs";
import { getSignedInUserId } from "@/lib/ai-access";
import { quotaMessage, refundAiTurn, takeAiTurn, type AiTurn } from "@/lib/ai-quota";
import { reportAiFallback } from "@/lib/server-fault";
import { brand } from "@/lib/brand.mjs";
import { geminiFailureCode, generateGeminiText, parseGeminiJson, shouldUseRoughEstimate } from "@/lib/gemini";
import { MAX_AI_BODY_CHARS, REQUEST_TOO_LARGE, checkBodySize } from "@/lib/image-payload.mjs";

// Better and Premium for the lines already on the quote, each upgrade priced.
// Called when the trade taps Standard, Better, Premium in the quote builder.
// Any failure answers { aiPowered: false } so the builder keeps the older lists.

export const maxDuration = 90;

const LineSchema = z.object({
  type: z.string().max(20).optional(),
  description: z.string().trim().min(1).max(200),
  quantity: z.number().min(0).max(10000),
  unit: z.string().max(30).optional(),
  rate: z.number().min(0).max(50000),
});

const TiersRequestSchema = z.object({
  notes: z.string().trim().max(3000).optional(),
  title: z.string().trim().max(150).optional(),
  trade: z.string().trim().max(100).optional(),
  items: z.array(LineSchema).min(1, "Add a line to the quote first.").max(50),
  pricingMemory: z
    .object({
      laborHourlyRate: z.number().positive().optional(),
      laborDayRate: z.number().positive().optional(),
    })
    .optional(),
});

export async function POST(request: NextRequest) {
  let takenTurn: { userId: string; turn: AiTurn } | null = null;
  try {
    const declaredLength = request.headers.get("content-length");
    const declaredSize = checkBodySize(declaredLength, "", MAX_AI_BODY_CHARS, REQUEST_TOO_LARGE);
    if (!declaredSize.ok) return NextResponse.json({ error: declaredSize.error }, { status: declaredSize.status });

    const userId = await getSignedInUserId(request);
    if (!userId) {
      return NextResponse.json({ aiPowered: false, reason: "signed_out" });
    }
    const rateCheck = await checkRateLimit(`ai-tiers:user:${userId}`, 15, 60000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment before trying again." },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec || 60) } }
      );
    }

    const rawText = await request.text();
    const sized = checkBodySize(declaredLength, rawText, MAX_AI_BODY_CHARS, REQUEST_TOO_LARGE);
    if (!sized.ok) return NextResponse.json({ error: sized.error }, { status: sized.status });
    let rawBody: unknown = null;
    try {
      rawBody = rawText ? JSON.parse(rawText) : null;
    } catch {
      rawBody = null;
    }
    const parsed = TiersRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input data." }, { status: 422 });
    }
    const { notes = "", title = "", trade = "", items, pricingMemory } = parsed.data;

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey) return NextResponse.json({ aiPowered: false, reason: "no_ai" });

    const turn = await takeAiTurn(userId, "generate");
    if (!turn.allowed) {
      return NextResponse.json(
        { error: quotaMessage(turn, "generate") },
        { status: 429, headers: { "Retry-After": String(turn.retryAfterSec || 3600) } }
      );
    }
    takenTurn = { userId, turn };

    const labourRate = pricingMemory?.laborHourlyRate
      ? `£${pricingMemory.laborHourlyRate}/hr`
      : pricingMemory?.laborDayRate
        ? `£${pricingMemory.laborDayRate}/day`
        : "a realistic UK rate (£40-£65/hr)";
    const lines = items
      .map(
        (item, index) =>
          `${index + 1}. [${item.type || "material"}] ${item.description} — ${item.quantity} ${item.unit || "each"} at £${item.rate}`
      )
      .join("\n");

    const systemInstruction =
      `You are the quoting assistant for ${brand.name}, helping UK tradespeople offer Standard, Better, and Premium prices. ` +
      "Standard is the quote exactly as priced below. " +
      "Write in British spelling. Every price is before VAT. " +
      TIER_UPGRADES_PROMPT;

    try {
      const responseText = await generateGeminiText({
        apiKey,
        contents: [
          {
            role: "user",
            parts: [
              {
                text:
                  `Trade: ${trade || "General building"}\n` +
                  `Contractor labour rate: ${labourRate}.\n` +
                  (title ? `Quote title: ${title}\n` : "") +
                  `Standard quote lines:\n${lines}\n\nJob notes:`,
              },
              { text: notes || title || "(no notes)" },
            ],
          },
        ],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            properties: { tierUpgrades: tierUpgradesSchema },
            required: ["tierUpgrades"],
          },
        },
      });
      const reply = parseGeminiJson(responseText) as { tierUpgrades?: unknown } | null;
      const upgrades = sanitizeTierUpgrades(reply?.tierUpgrades, { items, notes, title, trade });
      if (!upgrades) {
        reportAiFallback("generate", "tiers_bad_shape");
      } else {
        takenTurn = null;
        // Extra time on an upgrade is charged at the trade's own rate.
        const priced = (list: typeof upgrades.better) => {
          const rated = applySettingsLabourRates(list, pricingMemory) as Array<{ rate?: number }>;
          return list.map((upgrade, index) => ({ ...upgrade, rate: Number(rated[index]?.rate) || upgrade.rate }));
        };
        return NextResponse.json({
          aiPowered: true,
          tierUpgrades: { standard: upgrades.standard, better: priced(upgrades.better), premium: priced(upgrades.premium) },
        });
      }
    } catch (error) {
      if (!shouldUseRoughEstimate(error)) throw error;
      reportAiFallback("generate", `tiers_${geminiFailureCode(error)}`);
    }

    if (takenTurn) {
      await refundAiTurn(takenTurn.userId, "generate", takenTurn.turn);
      takenTurn = null;
    }
    return NextResponse.json({ aiPowered: false, reason: "ai_unavailable" });
  } catch (error) {
    console.error("Error writing Better and Premium:", error);
    if (takenTurn) await refundAiTurn(takenTurn.userId, "generate", takenTurn.turn);
    return NextResponse.json({ aiPowered: false, reason: "error" });
  }
}
