import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sanitizeGeneratedQuote } from "@/lib/quote-ai.mjs";
import { estimateTradeJob } from "@/lib/trade-estimator.mjs";
import { applyQuotePrices, rememberedPricesPrompt } from "@/lib/price-memory.mjs";
import { buildChoiceOptions } from "@/lib/quote-options.mjs";
import { applyLabourAssumption } from "@/lib/labour-assumption.mjs";
import { TIER_CHANGES_PROMPT, tierChangesSchema } from "@/lib/tier-differences.mjs";
import { getSignedInUserId } from "@/lib/ai-access";
import { quotaMessage, refundAiTurn, takeAiTurn, type AiTurn } from "@/lib/ai-quota";
import { reportAiFallback } from "@/lib/server-fault";
import { brand } from "@/lib/brand.mjs";
import {
  geminiFailureCode,
  generateGeminiText,
  parseGeminiJson,
  shouldUseRoughEstimate,
} from "@/lib/gemini";
import {
  MAX_AI_BODY_CHARS,
  MAX_AI_PHOTOS,
  MAX_PHOTO_CHARS,
  PHOTO_TOO_LARGE,
  REQUEST_TOO_LARGE,
  TOO_MANY_PHOTOS,
  checkBodySize,
  validateAiPhotos,
} from "@/lib/image-payload.mjs";

// Above the 55 second Gemini wait, and within the function limit.
export const maxDuration = 90;

const GenerateRequestSchema = z.object({
  notes: z
    .string()
    .trim()
    .min(3, "Please provide at least 3 characters of job notes.")
    .max(2000, "Notes cannot exceed 2000 characters."),
  trade: z
    .string()
    .trim()
    .max(100)
    .optional(),
  photos: z
    .array(z.string().max(MAX_PHOTO_CHARS, PHOTO_TOO_LARGE))
    .max(MAX_AI_PHOTOS, TOO_MANY_PHOTOS)
    .optional(),
  pricingMemory: z
    .object({
      laborHourlyRate: z.number().positive().optional(),
      laborDayRate: z.number().positive().optional(),
      preferredMarkupPercent: z.number().min(0).max(100).optional(),
      remembered: z
        .array(
          z.object({
            key: z.string().max(160),
            description: z.string().max(200).optional(),
            unit: z.string().max(30),
            rate: z.number().min(0).max(50000),
            itemType: z.enum(["labor", "material", "service"]).optional(),
          })
        )
        .max(80)
        .optional(),
    })
    .optional(),
  tiers: z.boolean().optional(),
  vatRegistered: z.boolean().optional(),
});

interface LineItemResponse {
  type: "labor" | "material" | "service";
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  usualPrice?: boolean;
  rateSource?: "list" | "settings";
}

interface GenerateResponse {
  title: string;
  scopeOfWork: string;
  suggestedDepositPercent: number;
  items: LineItemResponse[];
  aiPowered: boolean;
  notice?: string;
  usualPrice?: boolean;
  options?: ReturnType<typeof buildChoiceOptions>;
  tierChanges?: {
    standard: string[];
    better: string[];
    premium: string[];
  };
}

export async function POST(request: NextRequest) {
  // Set once an hourly AI request is taken, cleared when Gemini gives a usable quote.
  let takenTurn: { userId: string; turn: AiTurn } | null = null;
  try {
    const declaredLength = request.headers.get("content-length");
    const declaredSize = checkBodySize(declaredLength, "", MAX_AI_BODY_CHARS, REQUEST_TOO_LARGE);
    if (!declaredSize.ok) {
      return NextResponse.json({ error: declaredSize.error }, { status: declaredSize.status });
    }

    // 1. Rate Limiting Check (15 requests/min per account when signed in, otherwise per address).
    // Many phones on one mobile network can share an address, so accounts are not counted by it.
    const userId = await getSignedInUserId(request);
    const rateSubject = userId ? `user:${userId}` : getClientIp(request);
    const rateCheck = await checkRateLimit(`ai-generate:${rateSubject}`, 15, 60000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Too many AI generation requests. Please wait a moment before trying again." },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSec || 60) },
        }
      );
    }

    // 2. Request Body & Schema Validation
    const rawText = await request.text();
    const sized = checkBodySize(declaredLength, rawText, MAX_AI_BODY_CHARS, REQUEST_TOO_LARGE);
    if (!sized.ok) {
      return NextResponse.json({ error: sized.error }, { status: sized.status });
    }
    let rawBody: unknown = null;
    try {
      rawBody = rawText ? JSON.parse(rawText) : null;
    } catch {
      rawBody = null;
    }
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parseResult = GenerateRequestSchema.safeParse(rawBody);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid input data." },
        { status: 422 }
      );
    }

    const { notes, trade, pricingMemory, tiers, vatRegistered } = parseResult.data;
    const chargeVat = vatRegistered === true;
    const photosCheck = validateAiPhotos(parseResult.data.photos);
    if (!photosCheck.ok) {
      return NextResponse.json({ error: photosCheck.error }, { status: 422 });
    }
    const photos = photosCheck.photos;
    const remembered = pricingMemory?.remembered || [];
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

    if (apiKey && userId) {
      const userLimit = await takeAiTurn(userId, "generate");
      if (!userLimit.allowed) {
        return NextResponse.json(
          { error: quotaMessage(userLimit, "generate") },
          { status: 429, headers: { "Retry-After": String(userLimit.retryAfterSec || 3600) } }
        );
      }
      takenTurn = { userId, turn: userLimit };

      const hasOwnLabour = Boolean(pricingMemory?.laborHourlyRate || pricingMemory?.laborDayRate);
      const rememberedPrices = rememberedPricesPrompt(remembered);
      let systemInstruction =
        `You are the quoting assistant for ${brand.name}, helping UK builders, electricians, plumbers, roofers, landscapers, and carpenters. ` +
        "Given tradesperson notes, return realistic UK trade itemised breakdowns in JSON format. " +
        "Write descriptions in British spelling (labour, colour, metre). " +
        (hasOwnLabour
          ? "Use the contractor labour rate given below for every labour line. Do not substitute a typical market rate. "
          : "Use realistic UK market rates in GBP (£): skilled labour should be £40-£65/hr or £220-£350/day. ") +
        (rememberedPrices
          ? "When the tradesperson's own prices are listed, use those rates and units for matching materials and jobs, and choose the quantities. "
          : "Materials at realistic trade supplier prices. ") +
        "Recommend a deposit % between 10 and 30 (default 20). " +
        "Every rate is the price before VAT. Do not add 20% VAT into the rate. " +
        "Keep the scope of works short: 2 to 4 plain sentences. " +
        "If the notes give labour as a number of days, count 8 hours for each day for each person working: 2 days for 2 people is 32 hours. " +
        "Bill that total as the quantity in hrs, at the rate for one person. Do not write the days, the people, or the sum in the description; it is added afterwards. " +
        "The scopeOfWork describes the Standard job only. Do not mention Better or Premium in it. " +
        "CRITICAL: NEVER hallucinate or claim legal trade accreditations (such as Gas Safe or NICEIC) unless explicitly mentioned in the notes. " +
        // The Standard / Better / Premium bullets are only asked for when the trade chose
        // that option. Writing them on every one-price quote made Gemini run past its deadline.
        (tiers ? TIER_CHANGES_PROMPT : "");

      const customLabor = pricingMemory?.laborHourlyRate
        ? `£${pricingMemory.laborHourlyRate}/hr`
        : pricingMemory?.laborDayRate
          ? `£${pricingMemory.laborDayRate}/day`
          : "standard UK rates";

      // Extract up to 3 site photos for multimodal AI visual assessment
      const imageParts = (photos || [])
        .slice(0, 3)
        .map((photoUrl) => {
          const match = photoUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
          if (match) {
            return {
              inlineData: {
                mimeType: match[1],
                data: match[2],
              },
            };
          }
          return null;
        })
        .filter((p): p is { inlineData: { mimeType: string; data: string } } => Boolean(p));

      if (imageParts.length > 0) {
        systemInstruction += ` MULTIMODAL SITE INSPECTION: ${imageParts.length} site photo(s) have been provided. Inspect visible site conditions, materials, dimensions, damages, and required prep/demolition work. Include any visually detected requirements as explicit line items.`;
      }

      // Separate system instruction from user content to resist prompt injection.
      // A failed Gemini call falls through to the rough estimate below.
      try {
        const responseText = await generateGeminiText({
          apiKey,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text:
                    `Target Trade Category: ${trade || "General Building & Renovation"}\n` +
                    `Contractor labour rate: ${customLabor}. Material markup about ${pricingMemory?.preferredMarkupPercent || 20}%.\n` +
                    (rememberedPrices ? `${rememberedPrices}\n` : "") +
                    "Itemize the following job notes into UK trade line items:",
                },
                { text: notes },
                ...imageParts,
              ],
            },
          ],
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseJsonSchema: {
              type: "object",
              properties: {
                title: {
                  type: "string",
                  description: "Concise professional title for the quote",
                },
                scopeOfWork: {
                  type: "string",
                  description: "Short professional scope of works, 2 to 4 sentences",
                },
                suggestedDepositPercent: {
                  type: "integer",
                  description: "Suggested deposit percentage (typically 15-25)",
                },
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      type: {
                        type: "string",
                        description: "One of: 'labor', 'material', 'service'",
                      },
                      description: {
                        type: "string",
                        description: "Clear description of material, labor task, or service",
                      },
                      quantity: {
                        type: "number",
                        description: "Numeric quantity",
                      },
                      unit: {
                        type: "string",
                        description: "Unit of measure (e.g. hrs, days, m², m, bags, unit, lot)",
                      },
                      rate: {
                        type: "number",
                        description: "Unit price or hourly/daily rate in GBP (£), excluding VAT",
                      },
                    },
                    required: ["type", "description", "quantity", "unit", "rate"],
                  },
                  description: "Itemized materials, labor tasks, and waste disposal services",
                },
                ...(tiers ? { tierChanges: tierChangesSchema } : {}),
              },
              required: [
                "title",
                "scopeOfWork",
                "suggestedDepositPercent",
                "items",
                ...(tiers ? ["tierChanges"] : []),
              ],
            },
          },
        });

        const parsed = parseGeminiJson(responseText);
        const cleaned = sanitizeGeneratedQuote(parsed, { notes });
        // A reply that is missing lines, or is not an object, uses the rough estimate.
        if (!cleaned.ok) {
          reportAiFallback("generate", "bad_shape");
        } else {
          takenTurn = null;
          const rememberedItems = applyLabourAssumption(
            applyQuotePrices(cleaned.items, remembered, pricingMemory),
            notes
          ) as LineItemResponse[];
          const result: GenerateResponse = {
            title: cleaned.title,
            scopeOfWork: cleaned.scopeOfWork,
            suggestedDepositPercent: cleaned.suggestedDepositPercent,
            items: rememberedItems,
            aiPowered: true,
            ...(cleaned.tierChanges ? { tierChanges: cleaned.tierChanges } : {}),
            ...(tiers
              ? {
                  options: buildChoiceOptions(rememberedItems, chargeVat, cleaned.suggestedDepositPercent, {
                    notes,
                    trade,
                    title: cleaned.title,
                    items: rememberedItems,
                    tierChanges: cleaned.tierChanges,
                  }),
                }
              : {}),
          };
          return NextResponse.json(result);
        }
      } catch (error) {
        if (!shouldUseRoughEstimate(error)) throw error;
        reportAiFallback("generate", geminiFailureCode(error));
      }
    }

    // No usable AI answer, so this request does not count towards the hourly allowance.
    if (takenTurn) {
      await refundAiTurn(takenTurn.userId, "generate", takenTurn.turn);
      takenTurn = null;
    }

    // Smart Trade Heuristic Engine (Covers all major UK trades offline or when GEMINI_API_KEY is pending)
    const estimate = estimateTradeJob(notes, trade || "", pricingMemory, photos);
    const rememberedItems = applyLabourAssumption(
      applyQuotePrices(estimate.items, remembered, pricingMemory),
      notes
    ) as LineItemResponse[];

    return NextResponse.json({
      title: estimate.title,
      scopeOfWork: estimate.scopeOfWork,
      suggestedDepositPercent: estimate.suggestedDepositPercent,
      items: rememberedItems,
      ...(tiers
        ? {
            options: buildChoiceOptions(rememberedItems, chargeVat, estimate.suggestedDepositPercent, {
              notes,
              trade,
              title: estimate.title,
              items: rememberedItems,
            }),
          }
        : {}),
      aiPowered: false,
      estimateOnly: true,
      notice:
        !userId && apiKey
          ? "Rough estimate. Sign in for AI prices, and change every price before you send it."
          : "Rough estimate. Change every price before you send it.",
    });
  } catch (error) {
    console.error("Error generating quote:", error);
    if (takenTurn) {
      reportAiFallback("generate", geminiFailureCode(error));
      await refundAiTurn(takenTurn.userId, "generate", takenTurn.turn);
    }
    return NextResponse.json(
      { error: "Failed to generate quote. Please verify input and try again." },
      { status: 500 }
    );
  }
}
