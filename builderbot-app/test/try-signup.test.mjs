import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Owner test on the Vercel preview, 16 Dec 2026: after a try-out quote nothing made it
// clear that signing up is how you send it, and the usage counts bar covered the sign-up bar.
test("the try-out says sign up to send, next to the preview's Accept", () => {
  const preview = read("components/demo/GuestQuotePreview.tsx");
  assert.match(preview, /Sign up free to send it/);
  assert.match(preview, /href="\/login\?next=\/quotes"/);
  const tryPage = read("app/try/TryClient.tsx");
  assert.equal((tryPage.match(/"Sign up free to send this quote"/g) || []).length, 2);
});

test("the usage counts bar is only fixed to the foot of the screen on the home page", () => {
  const consent = read("components/AnalyticsConsent.tsx");
  assert.match(consent, /const atFoot = pathname === "\/";/);
  assert.match(consent, /atFoot\s*\?\s*"no-print fixed inset-x-0 bottom-0/);
});

test("homepage sample caption sits outside the notes cover, and explains VAT", () => {
  const page = read("app/page.tsx");
  const cover = page.indexOf('className="demo-notes');
  const caption = page.indexOf("This sample is one price, from a VAT-registered trade.");
  assert.ok(cover > 0 && caption > cover);
  assert.match(page, /demo-notes pointer-events-none absolute inset-0 z-10 hidden flex-col/);
  assert.match(page, /border-t border-stone-200 px-4 py-3 text-xs leading-relaxed text-stone-600 sm:px-8">\s*This sample is one price/);
});

test("guessed sign-up links go to the sign-in page", () => {
  const config = read("next.config.ts");
  for (const path of ["/signup", "/sign-up", "/register"]) {
    assert.ok(config.includes(`{ source: "${path}", destination: "/login", permanent: false }`), path);
  }
});

test("AI drafts say where material prices come from and show waste allowances", () => {
  const memory = read("lib/price-memory.mjs");
  assert.match(memory, /export const MATERIAL_PRICES_LINE/);
  assert.match(read("app/try/TryClient.tsx"), /\$\{MATERIAL_PRICES_LINE\}/);
  assert.match(read("app/quotes/QuotesClient.tsx"), /Suggested prices are in\. \$\{MATERIAL_PRICES_LINE\}/);
  for (const route of ["app/api/quote/generate/route.ts", "app/api/quote/demo/route.ts"]) {
    assert.match(read(route), /plus about 10% for cuts/);
  }
});
