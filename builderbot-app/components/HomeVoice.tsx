"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, Sparkles, ArrowRight, Droplets, Zap, Hammer, PaintRoller, Lightbulb, type LucideIcon } from "lucide-react";
import SpeechGhostField from "@/components/SpeechGhostField";
import { rememberHomeNotes } from "@/lib/home-notes.mjs";
import { appendSpokenText, applyRecognitionResults } from "@/lib/speech-draft.mjs";
import { useAuth } from "./AuthProvider";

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

const DEMO_JOBS: { icon: LucideIcon; label: string; trade: string; text: string }[] = [
  {
    icon: Droplets,
    label: "Shower & Towel Rail",
    trade: "Plumbing",
    text: "En-suite shower replacement. Supply and fit thermostatic bar shower kit, riser rail, and chrome heated towel rail. Replace isolating valves and test. About 1 day on site.",
  },
  {
    icon: Zap,
    label: "Fuse Board Swap",
    trade: "Electrical",
    text: "Replace old fuse box with 10-way dual RCD metal consumer unit with surge protection (SPD). Test all existing circuits and issue an Electrical Installation Certificate (EIC). 1 day labour.",
  },
  {
    icon: Hammer,
    label: "Garden Decking",
    trade: "Joinery",
    text: "Build 20m² treated timber decking in back garden. Dig out and set 6 concrete footings, 4x2 treated sub-frame, grooved decking boards, handrail on one side. 2 days for 2 of us.",
  },
  {
    icon: PaintRoller,
    label: "Decorate Room",
    trade: "Decorating",
    text: "Prep, line and paint 4x5m living room. Fill cracks, 2 coats vinyl matt on ceiling and walls, gloss skirting boards and door frame. 2 days labour including paint & materials.",
  },
];

export default function HomeVoice() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const appliedSpeechRef = useRef("");
  const interimRef = useRef("");
  const stoppedRef = useRef(true);
  const queued = useRef<null | { text: string; mode: "example" | "typed" }>(null);
  const [notes, setNotes] = useState("");
  const [interim, setInterim] = useState("");
  const [recording, setRecording] = useState(false);
  const [hint, setHint] = useState("");
  const [leaving, setLeaving] = useState(false);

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
        setNotes((prev) => appendSpokenText(prev, next.delta, 2000));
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

  const stopMic = () => {
    stoppedRef.current = true;
    const recognition = recognitionRef.current;
    if (recording && recognition) {
      if (recognition.abort) recognition.abort();
      else recognition.stop();
    }
    interimRef.current = "";
    setInterim("");
    setRecording(false);
  };

  const openQuote = (text: string, mode: "example" | "typed", signedIn: boolean) => {
    try {
      // Signed-in people land in the quote builder with the notes filled in.
      // Signed-out people land on the try-it page, which builds straight away.
      const stored = rememberHomeNotes(window.sessionStorage, text, signedIn ? null : mode);
      if (!stored) {
        setLeaving(false);
        setHint("Say or type a few words about the job first, or tap an example.");
        return;
      }
    } catch {
      setLeaving(false);
      setHint("This browser blocked the handoff. Open Try and type the job there.");
      return;
    }
    router.push(signedIn ? "/quotes" : "/try");
  };

  useEffect(() => {
    if (loading || !queued.current) return;
    const job = queued.current;
    queued.current = null;
    openQuote(job.text, job.mode, Boolean(user));
    // openQuote is recreated each render and only reads the latest router and user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  const startQuote = (textOverride: string | undefined, mode: "example" | "typed") => {
    const spoken = textOverride ?? appendSpokenText(notes, interimRef.current, 2000);
    const text = spoken.trim();
    if (text.length < 3) {
      setHint("Say or type a few words about the job first, or tap an example.");
      return;
    }
    if (leaving) return;
    stopMic();
    setLeaving(true);
    setHint("");
    if (loading) {
      queued.current = { text, mode };
      setHint("One moment…");
      return;
    }
    openQuote(text, mode, Boolean(user));
  };

  const toggleVoice = () => {
    if (leaving) return;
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
      if (pending) setNotes((prev) => appendSpokenText(prev, pending, 2000));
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
      setHint("Listening. Talk about the job for about 30 seconds, then tap stop.");
    } catch {
      setRecording(false);
      setHint("Could not start the microphone. Type the job instead.");
    }
  };

  return (
    <div className="mt-5 w-full rounded-2xl border-2 border-clay-200 bg-white p-3.5 text-left shadow-lg sm:mt-6 sm:p-4 lg:mt-4">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="home-notes" className="block text-sm font-black text-ink">
          Talk, type, or try a 1-tap example
        </label>
        <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-clay-700 bg-clay-50 px-2 py-0.5 rounded-md border border-clay-200">
          Instant
        </span>
      </div>
      <p className="mt-1 text-sm leading-snug text-stone-600">
        Tap an example to build a quote now. Or type the job, then tap Build this quote.
      </p>

      <div className="mt-2.5">
        <p className="mb-1.5 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-stone-500">
          <Sparkles className="h-3 w-3 text-clay-600" />
          <span>Quick 1-tap examples:</span>
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {DEMO_JOBS.map((job) => {
            return (
              <button
                key={job.label}
                type="button"
                disabled={leaving}
                onClick={() => startQuote(job.text, "example")}
                aria-label={`Build a ${job.label} quote`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-left text-sm font-semibold text-stone-700 transition hover:border-clay-400 hover:bg-clay-50 hover:text-clay-800 active:scale-95 disabled:opacity-60"
              >
                <job.icon className="h-4 w-4 shrink-0 text-clay-700" strokeWidth={2} aria-hidden="true" />
                <span>{job.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <SpeechGhostField
        id="home-notes"
        value={notes}
        interim={interim}
        onChange={(value) => setNotes(value.slice(0, 2000))}
        rows={2}
        maxLength={2000}
        placeholder="Or type the job here, e.g. replace the consumer unit, 1 day on site."
        className="mt-2.5 w-full min-w-0 scroll-mb-16 rounded-xl border border-stone-300 bg-paper px-3 py-2 text-base text-ink focus-within:border-clay-600 focus-within:ring-1 focus-within:ring-clay-600"
        textareaClassName="min-h-14"
      />

      <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <button
          type="button"
          onClick={toggleVoice}
          disabled={leaving}
          aria-label={recording ? "Stop talking" : "Tap and talk from the van"}
          className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-base font-extrabold text-white shadow-md active:scale-[0.98] disabled:opacity-60 ${
            recording ? "animate-pulse bg-red-600" : "bg-clay-700 hover:bg-clay-800"
          }`}
        >
          {recording ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          <span>{recording ? "Stop" : "Talk"}</span>
        </button>
        <button
          type="button"
          onClick={() => startQuote(undefined, "typed")}
          disabled={leaving}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-3 text-base font-extrabold text-white shadow-md transition hover:bg-stone-800 active:scale-[0.98] disabled:opacity-60"
        >
          <span>{leaving ? "Opening the quote…" : "Build this quote"}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {hint && (
        <p className="mt-2 flex items-start gap-2 rounded-lg border border-clay-200 bg-clay-50/80 p-2 text-sm font-medium text-clay-800">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {hint}
        </p>
      )}
    </div>
  );
}
