"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Loader2, Mic, MicOff, Sparkles, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import GuestQuotePreview, { type GuestPreviewQuote } from "@/components/demo/GuestQuotePreview";
import { captureEvent } from "@/lib/analytics";
import { CONSENT_EVENT } from "@/lib/analytics-rules.mjs";
import {
  GUEST_EXAMPLES,
  GUEST_NOTES_MAX,
  clearGuestDemoQuote,
  readGuestDemoQuote,
  writeGuestDemoQuote,
} from "@/lib/guest-demo.mjs";
import SpeechGhostField from "@/components/SpeechGhostField";
import { HOME_NOTES_BUILD_KEY, HOME_NOTES_KEY, takeHomeNotes } from "@/lib/home-notes.mjs";
import { getSavedPricingMemory } from "@/lib/storage";
import { OWN_PRICES_LINE, TRY_PRICES_NOTE } from "@/lib/price-memory.mjs";
import { appendSpokenText, applyRecognitionResults } from "@/lib/speech-draft.mjs";

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: SpeechRecognitionResultItem;
    };
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function isPreviewQuote(value: unknown): value is GuestPreviewQuote {
  if (!value || typeof value !== "object") return false;
  const row = value as GuestPreviewQuote;
  return row.previewOnly === true && Array.isArray(row.items) && row.items.length > 0;
}

export default function TryClient() {
  const { user, loading } = useAuth();
  const signedIn = !loading && Boolean(user);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const appliedSpeechRef = useRef("");
  const interimRef = useRef("");
  const stoppedRef = useRef(true);
  const started = useRef(false);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const signupCardRef = useRef<HTMLDivElement | null>(null);
  const [signupCardInView, setSignupCardInView] = useState(false);
  const [restored, setRestored] = useState(false);
  const [notes, setNotes] = useState("");
  const [interim, setInterim] = useState("");
  const [recording, setRecording] = useState(false);
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quote, setQuote] = useState<GuestPreviewQuote | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [ownRates, setOwnRates] = useState<{ laborDayRate: number; laborHourlyRate: number } | null>(null);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  if (mounted && !hydrated) {
    setHydrated(true);
    try {
      const rates = getSavedPricingMemory();
      // Only a rate they chose. One worked out from old quotes is not "your rates".
      if (rates?.ratesSetByHand && (rates.laborDayRate > 0 || rates.laborHourlyRate > 0)) {
        setOwnRates({ laborDayRate: rates.laborDayRate, laborHourlyRate: rates.laborHourlyRate });
      }
      const pendingRaw = sessionStorage.getItem(HOME_NOTES_KEY);
      const buildFlag = sessionStorage.getItem(HOME_NOTES_BUILD_KEY);
      const pending = typeof pendingRaw === "string" ? pendingRaw.trim() : "";
      const auto = (buildFlag === "example" || buildFlag === "typed") && pending.length >= 3;
      if (auto) {
        // The homepage already asked for this quote. Show it being written
        // on the first paint, and do not bring back an older try-out on top.
        setNotes(pending.slice(0, GUEST_NOTES_MAX));
        setBusy(true);
      } else {
        const saved = readGuestDemoQuote(window.localStorage);
        if (isPreviewQuote(saved)) {
          setQuote(saved);
          setRestored(true);
        }
        if (pending) setNotes(pending.slice(0, GUEST_NOTES_MAX));
      }
    } catch {
      // A private browser can refuse storage. The try-out still works.
    }
  }

  // The bar at the foot of the screen repeats the sign-up card, so hide it while the card shows.
  useEffect(() => {
    const card = signupCardRef.current;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setSignupCardInView(entry.isIntersecting), {
      threshold: 0.2,
    });
    observer.observe(card);
    return () => observer.disconnect();
  }, [quote]);

  useEffect(() => {
    const trackStarted = () => {
      if (started.current) return;
      if (captureEvent("demo_started")) started.current = true;
    };
    trackStarted();
    window.addEventListener(CONSENT_EVENT, trackStarted);
    return () => window.removeEventListener(CONSENT_EVENT, trackStarted);
  }, []);

  useEffect(() => {
    const windowObj = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = windowObj.SpeechRecognition || windowObj.webkitSpeechRecognition;
    if (!SpeechRec) return;
    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-GB";
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      if (stoppedRef.current) return;
      const results: { isFinal: boolean; transcript: string }[] = [];
      for (let i = 0; i < event.results.length; i++) {
        results.push({
          isFinal: event.results[i].isFinal,
          transcript: event.results[i][0]?.transcript || "",
        });
      }
      const next = applyRecognitionResults(appliedSpeechRef.current, results);
      appliedSpeechRef.current = next.appliedFinals;
      interimRef.current = next.interim;
      setInterim(next.interim);
      if (next.delta) {
        setNotes((prev) => appendSpokenText(prev, next.delta, GUEST_NOTES_MAX));
      }
    };
    recognition.onerror = () => {
      setRecording(false);
      setInterim("");
      setHint("The microphone stopped. You can type the job instead.");
    };
    recognition.onend = () => {
      setRecording(false);
      setInterim("");
    };
    recognitionRef.current = recognition;
  }, []);

  const toggleVoice = () => {
    if (!recognitionRef.current) {
      setHint("This phone can't use the microphone here. Type a few notes instead.");
      return;
    }
    if (recording) {
      // Keep the words still in grey. Abort so a late result is not added twice.
      const pending = interimRef.current;
      stoppedRef.current = true;
      if (recognitionRef.current.abort) recognitionRef.current.abort();
      else recognitionRef.current.stop();
      if (pending) setNotes((prev) => appendSpokenText(prev, pending, GUEST_NOTES_MAX));
      interimRef.current = "";
      setRecording(false);
      setInterim("");
      setHint("Stopped. Read the notes, then build the quote.");
      return;
    }
    try {
      appliedSpeechRef.current = "";
      interimRef.current = "";
      stoppedRef.current = false;
      setInterim("");
      recognitionRef.current.start();
      setRecording(true);
      setHint("Listening. Talk about the job, then tap stop.");
    } catch {
      setRecording(false);
      setHint("Could not start the microphone. Type the job instead.");
    }
  };

  const buildQuote = useCallback(async (text: string, usedExample: boolean) => {
    const notesText = text.trim().slice(0, GUEST_NOTES_MAX);
    setNotes(notesText);
    setInterim("");
    setError("");
    captureEvent("demo_build_clicked", { used_example: usedExample });
    if (notesText.length < 3) {
      setError("Type a few words about the job.");
      captureEvent("demo_build_failed", { reason: "empty_input", used_example: usedExample });
      return;
    }
    setBusy(true);
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
    try {
      const response = await fetch("/api/quote/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ownRates ? { notes: notesText, rates: ownRates } : { notes: notesText }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !isPreviewQuote(data)) {
        captureEvent("demo_build_failed", {
          reason: response.status === 429 ? "daily_limit" : "ai_error",
          used_example: usedExample,
        });
        setError(
          (data && typeof data.error === "string" && data.error) ||
            "Could not build that quote. Please try again."
        );
        return;
      }
      setQuote(data);
      setRestored(false);
      writeGuestDemoQuote(window.localStorage, data, new Date().toISOString());
      captureEvent("demo_quote_generated", {
        ai_used: data.aiPowered === true,
        used_example: usedExample,
      });
      window.setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    } catch {
      captureEvent("demo_build_failed", { reason: "ai_error", used_example: usedExample });
      setError("Could not reach the quote helper. Check the signal and try again.");
    } finally {
      setBusy(false);
    }
  }, [ownRates]);

  const homeBuildStarted = useRef(false);

  // The homepage stores the notes, then opens this page. Wait one tick so a
  // strict-mode remount does not start the quote twice, then build it.
  useEffect(() => {
    if (homeBuildStarted.current) return;
    const timer = window.setTimeout(() => {
      if (homeBuildStarted.current) return;
      let pending: { notes: string; build: "example" | "typed" | null } | null = null;
      try {
        pending = takeHomeNotes(window.sessionStorage);
      } catch {
        setBusy(false);
        return;
      }
      if (!pending?.build) {
        setBusy(false);
        return;
      }
      homeBuildStarted.current = true;
      void buildQuote(pending.notes, pending.build === "example");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [buildQuote]);

  return (
    <div className={`mx-auto w-full min-w-0 max-w-3xl px-4 pt-3 sm:px-6 sm:pt-12 ${quote ? "page-with-bottom-bar" : "pb-8 sm:pb-12"}`}>
      <h1 className="text-xl font-black leading-tight tracking-tight text-ink sm:text-4xl">
        Try a quote before you sign up
      </h1>
      <p className="mt-1 text-sm leading-snug text-stone-700 sm:mt-3 sm:text-base sm:leading-relaxed">
        Type the job, or tap an example. Nothing is saved or sent.
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {GUEST_EXAMPLES.map((example) => (
          <button
            key={example.id}
            type="button"
            disabled={busy}
            onClick={() => void buildQuote(example.notes, true)}
            className="min-h-12 rounded-xl border border-stone-300 bg-white px-2 text-sm font-bold text-ink hover:bg-paper disabled:opacity-60 sm:px-3 sm:text-base"
          >
            {example.label}
          </button>
        ))}
      </div>

      <label htmlFor="try-notes" className="mt-3 block text-sm font-black text-ink">
        Job notes
      </label>
      <SpeechGhostField
        id="try-notes"
        value={notes}
        interim={interim}
        onChange={(value) => setNotes(value.slice(0, GUEST_NOTES_MAX))}
        rows={4}
        maxLength={GUEST_NOTES_MAX}
        placeholder="Kitchen tap is leaking. Replace the tap and check the pipe. About an hour on site."
        className="mt-1 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-3 text-base text-ink focus-within:border-clay-600 focus-within:ring-1 focus-within:ring-clay-600"
      />
      <p className="mt-1 text-xs text-stone-500">{notes.length}/{GUEST_NOTES_MAX}</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
        <button
          type="button"
          onClick={toggleVoice}
          className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-bold text-white ${
            recording ? "bg-red-600" : "bg-stone-800"
          }`}
        >
          {recording ? <MicOff className="h-5 w-5" aria-hidden="true" /> : <Mic className="h-5 w-5" aria-hidden="true" />}
          {recording ? "Stop" : "Talk"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void buildQuote(notes, false)}
          className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-clay-700 px-4 text-base font-extrabold text-white hover:bg-clay-800 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Sparkles className="h-5 w-5" aria-hidden="true" />}
          {busy ? "Writing the quote…" : "Build my quote"}
        </button>
      </div>
      {hint && <p className="mt-2 text-sm font-medium text-clay-800">{hint}</p>}
      {error && (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-950" role="alert">
          {error}
        </p>
      )}
      <div className="mt-4 text-sm leading-snug text-stone-600">
        {ownRates ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-semibold text-emerald-950">
            Using your rates: £{ownRates.laborDayRate} a day, £{ownRates.laborHourlyRate} an hour.{" "}
            <Link href="/day-rate-calculator" className="underline">
              Change them
            </Link>
          </p>
        ) : (
          <p>
            {TRY_PRICES_NOTE} {OWN_PRICES_LINE}{" "}
            <Link href="/day-rate-calculator" className="font-bold text-clay-700 underline">
              Work out your day rate
            </Link>
          </p>
        )}
      </div>

      {busy && !quote && (
        <div ref={resultRef} className="mt-8 scroll-mt-20" aria-live="polite">
          <QuoteSkeleton />
        </div>
      )}

      {quote && (
        <div ref={resultRef} className="mt-8 scroll-mt-20 space-y-4">
          {restored && !busy && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-stone-700">Your last try-out</p>
              <button
                type="button"
                onClick={() => {
                  try {
                    clearGuestDemoQuote(window.localStorage);
                  } catch {
                    // Storage refused. Clearing the screen is enough.
                  }
                  setQuote(null);
                  setRestored(false);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-sm font-bold text-ink hover:bg-paper"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Clear
              </button>
            </div>
          )}
          <div className="relative" aria-busy={busy}>
          <div className={`space-y-4 transition ${busy ? "pointer-events-none opacity-30 blur-[1px]" : ""}`}>
          {quote.notice && (
            <p className="rounded-xl border border-clay-200 bg-clay-50 px-3 py-3 text-sm font-semibold text-clay-900">
              {/^(rough estimate|ai draft)\b/i.test(quote.notice.trim())
                ? quote.notice
                : `${quote.estimateOnly ? "Rough estimate. " : "AI draft. "}${quote.notice}`}
            </p>
          )}
          <GuestQuotePreview quote={quote} />
          </div>
          {busy && (
            <div className="absolute inset-0" aria-live="polite">
              <div className="sticky top-24 flex justify-center pt-4">
              <div className="flex items-center gap-3 rounded-2xl bg-ink px-5 py-4 text-base font-bold text-white shadow-xl">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                Writing your new quote…
              </div>
              </div>
            </div>
          )}
          </div>
          <div ref={signupCardRef} className="rounded-2xl bg-ink p-5 text-white sm:p-6">
            <h2 className="text-2xl font-black tracking-tight">
              {signedIn ? "Save this in your account" : "Sign up free to send this"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/90">
              {signedIn
                ? "Open it in the quote builder, add your business name, then save it and send the link for your customer to accept."
                : "Create a free account and this quote will be waiting in the builder. Add your business name, check the prices, then send a link for a typed acceptance. No card."}
            </p>
            <Link
              href={signedIn ? "/quotes" : "/login?next=/quotes"}
              onClick={() => {
                if (!signedIn) captureEvent("demo_signup_clicked");
              }}
              className="mt-4 inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-white px-4 text-base font-extrabold text-ink"
            >
              {signedIn ? "Open it in the quote builder" : "Sign up free to send this quote"}
            </Link>
            {!signedIn && (
              <p className="mt-3 text-xs leading-relaxed text-white/80">
                The try-out cannot email anyone or make a customer link. That starts after you save the quote in your account.
              </p>
            )}
          </div>
          <div
            aria-hidden={signupCardInView}
            className={`fixed inset-x-0 z-40 border-t border-white/10 bg-ink px-4 pt-3 shadow-lg transition-opacity duration-200 lg:hidden ${
              signedIn ? "above-tab-bar pb-3" : "bottom-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            } ${signupCardInView || busy ? "invisible opacity-0" : "opacity-100"}`}
          >
            <Link
              href={signedIn ? "/quotes" : "/login?next=/quotes"}
              onClick={() => {
                if (!signedIn) captureEvent("demo_signup_clicked");
              }}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-white px-4 text-base font-extrabold text-ink"
            >
              {signedIn ? "Open it in the quote builder" : "Sign up free to send this quote"}
            </Link>
          </div>
        </div>
      )}

      <footer className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-stone-200 pt-4 text-sm font-semibold text-stone-700">
        {[
          ["/", "Back to home"],
          ["/pricing", "Pricing"],
          ["/privacy", "Privacy"],
          ["/terms", "Terms"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="inline-flex min-h-11 items-center underline underline-offset-4">
            {label}
          </Link>
        ))}
      </footer>
    </div>
  );
}

function QuoteSkeleton() {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm" role="status">
      <div className="flex items-center gap-3 text-base font-bold text-ink">
        <Loader2 className="h-5 w-5 animate-spin text-clay-700" aria-hidden="true" />
        Writing your quote…
      </div>
      <div className="mt-5 animate-pulse space-y-3" aria-hidden="true">
        <div className="h-5 w-2/3 rounded bg-stone-200" />
        <div className="h-3 w-full rounded bg-stone-100" />
        <div className="h-3 w-5/6 rounded bg-stone-100" />
        <div className="mt-5 space-y-2">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4">
              <div className="h-4 w-1/2 rounded bg-stone-200" />
              <div className="h-4 w-16 rounded bg-stone-200" />
            </div>
          ))}
        </div>
        <div className="mt-5 flex justify-end">
          <div className="h-7 w-28 rounded bg-stone-200" />
        </div>
      </div>
    </div>
  );
}
