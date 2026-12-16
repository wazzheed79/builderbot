import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// TestMyBuild, 16 Dec 2026: tapping Stop threw away the words still shown in grey.
const files = ["components/HomeVoice.tsx", "app/try/TryClient.tsx", "app/quotes/QuotesClient.tsx"];

for (const file of files) {
  test(`${file} keeps unfinished speech when Stop is tapped`, () => {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.match(src, /const pending = interimRef\.current;/);
    assert.match(src, /if \(pending\) set\w+\(\(prev\) => appendSpokenText\(prev, pending/);
    assert.match(src, /recognitionRef\.current\.abort\(\)/);
    assert.match(src, /if \(stoppedRef\.current\) return;/);
  });
}

test("the try page does not keep saying Listening after Stop", () => {
  const src = readFileSync(new URL("../app/try/TryClient.tsx", import.meta.url), "utf8");
  assert.match(src, /setHint\("Stopped\. Read the notes, then build the quote\."\)/);
});
