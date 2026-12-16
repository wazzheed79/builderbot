import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Owner feedback, 16 Dec 2026: people trying the app should not have to fill in
// an address and phone number before they can send a quote.
test("Settings only requires the business name", () => {
  const settings = read("app/settings/page.tsx");
  assert.equal((settings.match(/^\s*required\s*$/gm) || []).length, 1);
  assert.match(settings, /Company \/ Trading Name \*/);
  for (const label of ["Your name (optional)", "Business address (optional)", "Phone number (optional)", "Email address (optional)"]) {
    assert.ok(settings.includes(label), label);
  }
});

test("blank contact details are saved as empty text, not null", () => {
  const supabase = read("lib/supabase.ts");
  assert.match(supabase, /owner_name: profile\.ownerName \|\| ""/);
  assert.match(supabase, /phone: profile\.phone \|\| ""/);
  assert.match(supabase, /email: profile\.email \|\| ""/);
  assert.match(supabase, /address: profile\.address \|\| ""/);
});

test("the business name can be typed where the quote is blocked, without opening Settings", () => {
  const prompt = read("components/BusinessNamePrompt.tsx");
  assert.match(prompt, /saveBusinessProfile\(\{ \.\.\.getBusinessProfile\(\), companyName \}\)/);
  assert.match(prompt, /hasBusinessName\(companyName\)/);
  assert.match(prompt, /min-h-12/);
});
