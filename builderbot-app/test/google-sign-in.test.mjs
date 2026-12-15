import test from "node:test";
import assert from "node:assert/strict";
import {
  googleSignInEnabled,
  googleRedirectUrl,
  isGoogleCallback,
  googleNextPath,
  googleErrorCode,
  googleErrorMessage,
  isInAppBrowser,
} from "../lib/google-sign-in.mjs";
import { readAuthCallback } from "../lib/auth-callback.mjs";
import { pathAfterAuth, writeGuestDemoQuote } from "../lib/guest-demo.mjs";

test("the Google button is off unless the setting is exactly on", () => {
  assert.equal(googleSignInEnabled(undefined), false);
  assert.equal(googleSignInEnabled(""), false);
  assert.equal(googleSignInEnabled("true"), false);
  assert.equal(googleSignInEnabled("on"), true);
  assert.equal(googleSignInEnabled(" ON "), true);
});

test("Google comes back to this site's callback, on production and previews", () => {
  assert.equal(
    googleRedirectUrl("https://www.chuffedquotes.co.uk"),
    "https://www.chuffedquotes.co.uk/auth/callback?provider=google"
  );
  assert.equal(
    googleRedirectUrl("https://builderbot-app-git-feature-google-sign-in-wazzheed79.vercel.app/"),
    "https://builderbot-app-git-feature-google-sign-in-wazzheed79.vercel.app/auth/callback?provider=google"
  );
});

test("a same-site next path is carried through, anything else is dropped", () => {
  assert.equal(
    googleRedirectUrl("https://www.chuffedquotes.co.uk", "/quotes"),
    "https://www.chuffedquotes.co.uk/auth/callback?provider=google&next=%2Fquotes"
  );
  assert.equal(
    googleRedirectUrl("https://www.chuffedquotes.co.uk", "https://evil.example/steal"),
    "https://www.chuffedquotes.co.uk/auth/callback?provider=google"
  );
  assert.equal(
    googleRedirectUrl("https://www.chuffedquotes.co.uk", "//evil.example"),
    "https://www.chuffedquotes.co.uk/auth/callback?provider=google"
  );
});

test("the callback knows a Google return and its next path", () => {
  assert.equal(isGoogleCallback("?provider=google&code=abc"), true);
  assert.equal(isGoogleCallback("?code=abc"), false);
  assert.equal(googleNextPath("?provider=google&next=%2Fquotes&code=abc"), "/quotes");
  assert.equal(googleNextPath("?provider=google&code=abc"), null);
  assert.equal(googleNextPath("?provider=google&next=https%3A%2F%2Fevil.example"), "/dashboard");
});

test("cancelling on Google's page reads as cancelled, other faults as failed", () => {
  const cancelled = "?provider=google&error=access_denied&error_code=access_denied&error_description=The+user+denied";
  assert.equal(readAuthCallback(cancelled, "").kind, "error");
  assert.equal(googleErrorCode(cancelled, ""), "cancelled");
  assert.equal(googleErrorCode("?provider=google&error=server_error&error_description=Unable+to+exchange", ""), "failed");
  assert.equal(googleErrorCode("?provider=google", "#error=invalid_request"), "failed");
});

test("Google error messages are plain English, with no codes", () => {
  assert.match(googleErrorMessage("cancelled"), /^Google sign-in was cancelled\./);
  assert.match(googleErrorMessage("failed"), /didn't work this time/);
  assert.match(googleErrorMessage("anything-else"), /didn't work this time/);
  assert.equal(googleErrorMessage(null), null);
  assert.equal(googleErrorMessage(""), null);
  for (const code of ["cancelled", "failed", "unavailable", "x"]) {
    assert.doesNotMatch(googleErrorMessage(code), /access_denied|error|_/i);
  }
});

test("a try-out quote still sends a Google sign-in to the quote builder", () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  assert.equal(pathAfterAuth(googleNextPath("?provider=google&code=abc"), storage), "/dashboard");
  writeGuestDemoQuote(storage, {
    title: "En-suite refit",
    notes: "",
    items: [{ description: "Shower", quantity: 1, unit: "unit", rate: 245, type: "material" }],
    options: [],
    estimateOnly: true,
    notice: "",
  }, new Date().toISOString());
  assert.equal(pathAfterAuth(googleNextPath("?provider=google&code=abc"), storage), "/quotes");
});

test("app built-in browsers are spotted, normal phone browsers are not", () => {
  const inApp = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.33.108;]",
    "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.48.108;]",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109",
    "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 trill_370103 BytedanceWebview/d8a21c6",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.1.0 JsSdk/2.0 NetType/WIFI",
  ];
  for (const ua of inApp) assert.equal(isInAppBrowser(ua), true, ua);
  const normal = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  ];
  for (const ua of normal) assert.equal(isInAppBrowser(ua), false, ua);
  assert.equal(isInAppBrowser(""), false);
});
