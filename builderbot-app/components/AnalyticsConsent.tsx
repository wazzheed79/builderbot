"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { brand } from "@/lib/brand.mjs";
import { isSignInHandoffPath } from "@/lib/public-pages.mjs";
import { CONSENT_EVENT } from "@/lib/analytics-rules.mjs";
import {
  analyticsConfigured,
  readConsent,
  rememberConsent,
  startAnalytics,
  syncSessionRecording,
  type AnalyticsConsent,
} from "@/lib/analytics";

function subscribeConsent(onStoreChange: () => void) {
  window.addEventListener(CONSENT_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(CONSENT_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export default function AnalyticsConsentBanner() {
  const pathname = usePathname();
  const configured = analyticsConfigured();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const choice = useSyncExternalStore(subscribeConsent, readConsent, () => null);

  useEffect(() => {
    if (choice === "accepted") void startAnalytics();
  }, [choice]);

  useEffect(() => {
    syncSessionRecording(pathname);
  }, [pathname]);

  if (!configured || !mounted || choice || isSignInHandoffPath(pathname)) return null;

  const choose = (next: AnalyticsConsent) => {
    rememberConsent(next);
  };

  // On the home page the bar is a slim strip at the foot, so it does not cover the try box.
  // Other pages have their own bars at the foot (the try-it sign-up, the phone tab bar), so it
  // goes back to a strip at the top there and never covers them.
  const atFoot = pathname === "/";

  return (
    <div
      role="region"
      aria-label="Usage counts"
      className={
        atFoot
          ? "no-print fixed inset-x-0 bottom-0 z-[60] border-t border-stone-200 bg-white/95 px-3 py-1 shadow-none backdrop-blur pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:px-4"
          : "no-print border-b border-stone-200 bg-white px-3 py-1.5 sm:px-4"
      }
    >
      <div className="mx-auto flex w-full max-w-5xl items-center gap-2">
        <p className="min-w-0 flex-1 text-[11px] leading-4 text-stone-700 sm:truncate sm:text-xs sm:leading-5">
          <span className="sm:hidden">Optional counts. No advertising. Nothing is sent until you accept.</span>
          <span className="hidden sm:inline">
            Optional usage counts help improve {brand.name}. No advertising, and nothing is sent until you accept.
          </span>
        </p>
        <button
          type="button"
          onClick={() => choose("declined")}
          className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-bold text-ink"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => choose("accepted")}
          className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-clay-700 px-2.5 text-xs font-bold text-white"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
