import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rememberHomeNotes, takeHomeNotes, HOME_NOTES_BUILD_KEY, HOME_NOTES_KEY } from "../lib/home-notes.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function memoryStorage() {
  const data = {};
  return {
    data,
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

test("homepage notes are handed over once, with a build flag for the try-it page", () => {
  const storage = memoryStorage();
  assert.equal(rememberHomeNotes(storage, "  hi  ", "typed"), false);
  assert.equal(rememberHomeNotes(storage, "Replace the kitchen tap", "example"), true);
  assert.equal(storage.data[HOME_NOTES_KEY], "Replace the kitchen tap");
  assert.equal(storage.data[HOME_NOTES_BUILD_KEY], "example");

  const taken = takeHomeNotes(storage);
  assert.deepEqual(taken, { notes: "Replace the kitchen tap", build: "example" });
  assert.equal(takeHomeNotes(storage), null);

  rememberHomeNotes(storage, "Paint the hall", null);
  assert.equal(storage.data[HOME_NOTES_BUILD_KEY], undefined);
  assert.deepEqual(takeHomeNotes(storage), { notes: "Paint the hall", build: null });
});

test("a homepage example builds the quote in one tap, and typed notes do too", () => {
  const home = read("components/HomeVoice.tsx");
  assert.match(home, /startQuote\(job\.text, "example"\)/);
  assert.match(home, /startQuote\(undefined, "typed"\)/);
  assert.match(home, /Tap an example to build a quote now/);
  assert.match(home, /Build this quote/);
  assert.doesNotMatch(home, /Tap "Build this quote" below/);
  assert.match(home, /rememberHomeNotes\(/);

  const tryPage = read("app/try/TryClient.tsx");
  assert.match(tryPage, /takeHomeNotes\(window\.sessionStorage\)/);
  assert.match(tryPage, /pending\.build === "example"/);
  assert.match(tryPage, /setBusy\(true\)/);
});

test("signed-out desktop nav is the public links, and the usage bar stays a slim footer strip", () => {
  const nav = read("components/AppNav.tsx");
  assert.match(nav, /const desktopItems = user \? navItems : publicNavItems/);
  assert.match(nav, /name: "Pricing", href: "\/pricing"/);
  assert.match(nav, /name: "Day rate", href: "\/day-rate-calculator"/);
  assert.match(nav, /name: "Dashboard"/);
  assert.match(nav, /desktopItems\.map/);

  const consent = read("components/AnalyticsConsent.tsx");
  assert.match(consent, /const atFoot = pathname === "\/";/);
  assert.match(consent, /Nothing is sent until you accept/);
  assert.match(consent, /No advertising/);
  assert.match(consent, /inline-flex h-8 shrink-0/);
  assert.doesNotMatch(consent, /min-h-11/);
});
