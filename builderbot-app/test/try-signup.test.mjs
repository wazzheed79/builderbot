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
