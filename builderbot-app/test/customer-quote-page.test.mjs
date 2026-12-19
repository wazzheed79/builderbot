import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the terms error sits under the checkbox and does not replace it", () => {
  const page = readFileSync(new URL("../app/q/[id]/CustomerQuoteClient.tsx", import.meta.url), "utf8");
  assert.match(page, /id="acceptance-terms"/);
  assert.match(page, /aria-describedby=\{decisionError === TERMS_ERROR \? "acceptance-terms-error" : undefined\}/);
  assert.match(page, /id="acceptance-terms-error"/);
  assert.match(page, /I agree to the terms, scope of work/);
  assert.match(page, /if \(e\.target\.checked\) setDecisionError\(null\)/);
});

test("progress steps use green for done, slate for the current step, and red only when declined or expired", () => {
  const page = readFileSync(new URL("../app/q/[id]/CustomerQuoteClient.tsx", import.meta.url), "utf8");
  assert.match(page, /state === "done"[\s\S]*bg-emerald-100/);
  assert.match(page, /state === "current"[\s\S]*bg-slate-900/);
  assert.match(page, /state === "problem"[\s\S]*bg-rose-100/);
  assert.match(page, /label: "3\. Declined"/);
  assert.match(page, /label: "3\. Expired"/);
  assert.equal(page.includes("bg-clay-700 text-white ring-4 ring-clay-100"), false);
});

test("the hero total is in the document before the line items", () => {
  const page = readFileSync(new URL("../app/q/[id]/CustomerQuoteClient.tsx", import.meta.url), "utf8");
  const hero = page.indexOf("<QuoteHero");
  const lines = page.indexOf("Itemised cost breakdown");
  assert.ok(hero !== -1 && hero < lines);
  const markup = page.slice(page.indexOf("function QuoteHero"), page.indexOf("function formatIssuedDate"));
  assert.match(markup, /data-quote-hero-total/);
  assert.match(markup, /text-3xl/);
  assert.match(markup, /Valid for/);
});

test("the customer quote route shows a loading state instead of a blank page", () => {
  const loading = readFileSync(new URL("../app/q/[id]/loading.tsx", import.meta.url), "utf8");
  assert.match(loading, /Opening customer link/);
  const quotes = readFileSync(new URL("../app/quotes/QuotesClient.tsx", import.meta.url), "utf8");
  assert.match(quotes, /Opening customer link…/);
  assert.match(quotes, /Send by email/);
  assert.match(quotes, /getEmailShareUrl/);
  assert.match(quotes, /publishQuote\("issue"\)/);
  assert.match(quotes, /publishQuote\("share"\)/);
  assert.match(quotes, /openMailtoWithoutBlankTab/);
  assert.doesNotMatch(quotes, /window\.location\.href = mailto/);
  assert.match(quotes, /ready && !user/);
});

test("the trade opening their own customer link gets a preview and cannot accept or decline", () => {
  const page = readFileSync(new URL("../app/q/[id]/CustomerQuoteClient.tsx", import.meta.url), "utf8");
  assert.match(page, /const ownerPreview = Boolean\(storedQuote\) \|\| serverSaysOwner/);
  assert.match(page, /const customerCanDecide = status === "pending" && !ownerPreview/);
  assert.match(page, /\{customerCanDecide && \(\s*<div className="quote-sticky-accept/);
  assert.match(page, /status === "pending" && ownerPreview \?[\s\S]*data-owner-preview/);
  assert.equal(page.match(/if \(ownerPreview\) \{\s*setDecisionError\(OWNER_PREVIEW_MESSAGE\)/g)?.length, 2);
  assert.equal(page.match(/headers: await getAuthHeaders\(\)/g)?.length, 2);

  const route = readFileSync(new URL("../app/api/quote/[id]/route.ts", import.meta.url), "utf8");
  assert.match(route, /isOwner,/);
  assert.match(route, /if \(await isQuoteOwner\(request, id\)\) \{\s*return NextResponse\.json\(\{ error: OWN_QUOTE_DECISION_ERROR \}, \{ status: 403 \}\)/);
});
