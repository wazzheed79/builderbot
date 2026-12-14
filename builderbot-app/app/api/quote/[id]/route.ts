import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fetchPublicQuoteByToken, quoteOwnerId, submitPublicDecision } from "@/lib/supabase-server";
import { getSignedInUserId } from "@/lib/ai-access";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  TYPED_ACCEPTANCE_REQUIRED,
  TYPED_ACCEPTANCE_TOO_LONG,
} from "@/lib/acceptance-record.mjs";
import { QUOTE_CHANGED_MESSAGE, seenPricesMatch } from "@/lib/quote-version.mjs";

const OWN_QUOTE_DECISION_ERROR =
  "This is your own quote. Only your customer can accept or decline it, from the link you send them.";

/** True when the signed-in tradesperson who owns this quote is the one asking. */
async function isQuoteOwner(request: NextRequest, token: string): Promise<boolean> {
  const [ownerId, userId] = await Promise.all([quoteOwnerId(token), getSignedInUserId(request)]);
  return Boolean(ownerId && userId && ownerId === userId);
}

// Validation schema for digital acceptance/decline
const DecisionPayloadSchema = z.object({
  status: z.enum(["Accepted", "Rejected"], {
    message: "Status must be either 'Accepted' or 'Rejected'.",
  }),
  signatureName: z
    .string()
    .trim()
    .max(100, TYPED_ACCEPTANCE_TOO_LONG)
    .optional(),
  selectedOptionId: z.string().trim().max(80).optional(),
  reason: z
    .string()
    .trim()
    .max(1000, "Reason cannot exceed 1000 characters.")
    .optional(),
  startWithinCancellation: z.boolean().optional(),
  seenFingerprint: z.string().max(20000).optional(),
  seenTotal: z.number().finite().optional(),
  seenVat: z.number().finite().optional(),
  seenDeposit: z.number().finite().optional(),
});

// GET: Token-only quote lookup with automatic expiry check & bank details protection
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Security: Only accept unguessable public tokens (reject sequential IDs like BB-1042)
    if (!id || typeof id !== "string" || !id.startsWith("q_") || id.length < 16) {
      return NextResponse.json(
        { error: "Invalid quotation token format. Public access requires a secure link." },
        { status: 400 }
      );
    }

    const [result, isOwner] = await Promise.all([
      fetchPublicQuoteByToken(id),
      isQuoteOwner(request, id),
    ]);
    if (!result) {
      return NextResponse.json({ error: "Quotation not found or expired." }, { status: 404 });
    }

    return NextResponse.json({
      quote: result.quote,
      contractor: result.contractor,
      isExpired: result.isExpired,
      isOwner,
    });
  } catch (error) {
    console.error("API error in GET /api/quote/[token]:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST: Secure digital sign / decline with state transition & IP audit logging
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id || typeof id !== "string" || !id.startsWith("q_") || id.length < 16) {
      return NextResponse.json(
        { error: "Invalid quotation token format. Public decisions require a secure link." },
        { status: 400 }
      );
    }

    // Rate Limiting Check (10 decision attempts per minute per IP)
    const clientIp = getClientIp(request);
    const rateCheck = await checkRateLimit(`quote-decision:${clientIp}`, 10, 60000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment before trying again." },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec || 60) } }
      );
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parseResult = DecisionPayloadSchema.safeParse(rawBody);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.issues[0]?.message || "Invalid input." },
        { status: 422 }
      );
    }

    const { status, signatureName, reason, selectedOptionId, startWithinCancellation, seenFingerprint, seenTotal, seenVat, seenDeposit } =
      parseResult.data;

    // The trade opening their own customer link must not accept or decline it by mistake.
    if (await isQuoteOwner(request, id)) {
      return NextResponse.json({ error: OWN_QUOTE_DECISION_ERROR }, { status: 403 });
    }

    // A typed name is required. The acceptance row itself is written in the database.
    if (status === "Accepted" && (!signatureName || signatureName.length === 0)) {
      return NextResponse.json({ error: TYPED_ACCEPTANCE_REQUIRED }, { status: 422 });
    }

    // The prices on the customer's screen have to match the quote now stored.
    // The database checks the total again while the row is locked.
    if (status === "Accepted" && seenFingerprint) {
      const current = await fetchPublicQuoteByToken(id);
      if (current?.quote) {
        const quote = current.quote as unknown as Record<string, unknown>;
        const matches = seenPricesMatch(quote, {
          selectedOptionId,
          fingerprint: seenFingerprint,
          total: seenTotal,
          vat: seenVat,
          deposit: seenDeposit,
        });
        if (!matches) {
          return NextResponse.json({ error: QUOTE_CHANGED_MESSAGE }, { status: 409 });
        }
      }
    }

    const money = status === "Accepted" ? { total: seenTotal, vat: seenVat, deposit: seenDeposit } : {};
    const decisionResult = await submitPublicDecision(id, status, {
      signatureName,
      reason,
      clientIp,
      selectedOptionId,
      startWithinCancellation,
      seenTotal: money.total ?? null,
      seenVat: money.vat ?? null,
      seenDeposit: money.deposit ?? null,
    });

    if (!decisionResult.success) {
      return NextResponse.json(
        { error: decisionResult.error || "Failed to update quotation." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      status,
      depositCovers: decisionResult.depositCovers ?? null,
      stagePayments: decisionResult.stagePayments ?? [],
      acceptedAt: decisionResult.acceptedAt ?? null,
      version: decisionResult.version ?? null,
      startWithinCancellation: decisionResult.startWithinCancellation ?? startWithinCancellation ?? null,
    });
  } catch (error) {
    console.error("API error in POST /api/quote/[token]:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
