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

  // On the home page the bar sits at the foot of the screen, out of the way of the first screen.
  // Other pages have their own bars at the foot (the try-it sign-up, the phone tab bar), so it
  // goes back to a strip at the top there and never covers them.
  const atFoot = pathname === "/";

  return (
    <div
      role="region"
      aria-label="Usage counts"
      className={
        atFoot
          ? "no-print fixed inset-x-0 bottom-0 z-[60] border-t border-stone-200 bg-white/95 px-3 py-2 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3"
          : "no-print border-b border-stone-200 bg-white px-3 py-2 sm:px-4 sm:py-3"
      }
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2 sm:gap-3">
        <p className="min-w-0 flex-1 text-xs leading-snug text-stone-700 sm:text-sm">
          Optional usage counts help improve {brand.name}. No advertising, and nothing is sent until you accept.
        </p>
        <button
          type="button"
          onClick={() => choose("declined")}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 text-sm font-bold text-ink sm:min-h-12 sm:px-4"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => choose("accepted")}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-clay-700 px-3 text-sm font-bold text-white sm:min-h-12 sm:px-4"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
