"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  FileText,
  Share2,
  CheckCircle2,
  RotateCcw,
  Wrench,
  User,
  HelpCircle,
  Mic,
  MicOff,
  Calculator,
  Eye,
  Mail,
  Save,
  MessageCircle,
  Camera,
  ReceiptPoundSterling,
  ListPlus,
  Trash2,
  MessageSquare,
  Loader2,
} from "lucide-react";
import {
  LineItem,
  saveQuote,
  saveCustomer,
  roundMoney,
  getPricingMemory,
  savePricingMemory,
  getQuoteById,
  deleteQuote,
  reassignStoredQuoteId,
  convertQuoteToInvoice,
  saveQuoteTemplate,
  deleteQuoteTemplate,
  templateFromQuote,
  recalculateQuoteTotals,
  DEFAULT_BUSINESS_PROFILE,
  type Quote,
  type QuoteOption,
} from "@/lib/storage";
import { useBusinessProfile, useClientReady, useCustomerList, useInvoiceList, useQuoteList, useSavedQuoteTemplates } from "@/lib/live-store";
import { canCreateInvoiceFromQuote } from "@/lib/invoice-rules.mjs";
import SpeechGhostField from "@/components/SpeechGhostField";
import { HOME_NOTES_BUILD_KEY, HOME_NOTES_KEY } from "@/lib/home-notes.mjs";
import { appendSpokenText, applyRecognitionResults } from "@/lib/speech-draft.mjs";
import {
  builderCanTakeGuestDemo,
  clearGuestDemoQuote,
  guestDemoToBuilderFields,
  readGuestDemoQuote,
} from "@/lib/guest-demo.mjs";
import { validateAiPhotos } from "@/lib/image-payload.mjs";
import QuoteTemplatesBar, {
  QuoteTemplate,
  DEFAULT_QUOTE_TEMPLATES,
} from "@/components/quotes/QuoteTemplatesBar";
import MarginCalculator from "@/components/quotes/MarginCalculator";
import { callOutLine } from "@/lib/call-out.mjs";
import LineItemEditor from "@/components/quotes/LineItemEditor";
import PriceListPicker from "@/components/quotes/PriceListPicker";
import DeleteDraftQuote from "@/components/quotes/DeleteDraftQuote";
import SitePhotosUploader from "@/components/quotes/SitePhotosUploader";
import {
  getWhatsAppShareUrl,
  getSmsShareUrl,
  formatWhatsAppQuoteMessage,
  getWhatsAppFollowUpUrl,
  formatWhatsAppFollowUpMessage,
  getEmailShareUrl,
} from "@/lib/share";
import { EMAIL_APP_MISSING, openMailtoWithoutBlankTab } from "@/lib/open-email.mjs";
import { isFirstShare, statusAfterIssue, statusAfterShare } from "@/lib/quote-share-status.mjs";
import { deleteCloudQuote, getAuthHeaders, syncQuoteToCloud } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";
import { loadPriceList, rememberLinePrice } from "@/lib/price-memory";
import { pricingMemoryForQuote } from "@/lib/price-memory.mjs";
import EmailTypoHint from "@/components/EmailTypoHint";
import { suggestEmailFix } from "@/lib/email-typo.mjs";
import { buildChoiceOptions } from "@/lib/quote-options.mjs";
import { tierUpgradesFromOptions } from "@/lib/tier-upgrades.mjs";
import { confirmedHourlyRate, needsHourlyRateConfirm } from "@/lib/rate-confirm.mjs";
import { tierChangesFromOptions } from "@/lib/tier-differences.mjs";
import TierChangeList from "@/components/quotes/TierChangeList";
import { quoteDraftForSave } from "@/lib/quote-draft.mjs";
import {
  clearWorkingDraft,
  cloudSyncPlan,
  autosaveRowToRetire,
  ensureCloudIdentity,
  readWorkingDraft,
  draftIsSaved,
  recoveryWhenLabel,
  shouldOfferRecovery,
  snapshotHasWork,
  toCloudDraftQuote,
  writeWorkingDraft,
} from "@/lib/quote-autosave.mjs";
import { discardQuotePlan } from "@/lib/quote-discard.mjs";
import { BUSINESS_NAME_PROMPT, hasBusinessName } from "@/lib/business-name.mjs";
import { captureEvent } from "@/lib/analytics";
import { customerForQuote } from "@/lib/quote-customer-rules.mjs";
import { QuoteFollowUp } from "@/components/quotes/QuoteFollowUp";
import { BusinessNamePrompt } from "@/components/BusinessNamePrompt";
import VatTotals from "@/components/VatTotals";
import ScopeNotes from "@/components/quotes/ScopeNotes";
import NumberField from "@/components/NumberField";
import { todayInLondon } from "@/lib/london-date.mjs";
import {
  QUOTE_VALIDITY_MAX_DAYS,
  QUOTE_VALIDITY_MIN_DAYS,
  clampValidityDays,
  effectiveValidityDays,
} from "@/lib/quote-rules.mjs";
import { useTodayIso } from "@/components/invoices/useTodayIso";
import { tierPriceCaption, vatPresentation } from "@/lib/vat.mjs";
import { buildPaymentSchedule, DEPOSIT_COVERS_MAX, MAX_STAGE_PAYMENTS } from "@/lib/payment-schedule.mjs";
import type { StagePayment } from "@/lib/storage";
import {
  LOCKED_QUOTE_MESSAGE,
  acceptanceLine,
  acceptanceLineForQuote,
  createNextVersion,
  earlyStartLine,
  isQuoteLocked,
  quoteHasFrozenHistory,
  quoteVersion,
  restoreLatestAcceptance,
  versionsForQuote,
} from "@/lib/quote-version.mjs";

type StageRow = StagePayment & { key: string };

function money(amount: number) {
  return amount.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResultList {
  length: number;
  [index: number]: {
    isFinal: boolean;
    [index: number]: SpeechRecognitionResultItem;
  };
}

interface SpeechRecognitionEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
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

function draftFingerprint(snapshot: Record<string, unknown>) {
  return JSON.stringify({
    clientName: snapshot.clientName,
    clientCompany: snapshot.clientCompany,
    clientAddress: snapshot.clientAddress,
    clientPhone: snapshot.clientPhone,
    clientEmail: snapshot.clientEmail,
    quoteTitle: snapshot.quoteTitle,
    notesInput: snapshot.notesInput,
    originalNotes: snapshot.originalNotes,
    items: snapshot.items,
    photos: snapshot.photos,
    choiceOptions: snapshot.choiceOptions,
    choiceIndex: snapshot.choiceIndex,
    vatEnabled: snapshot.vatEnabled,
    depositPercent: snapshot.depositPercent,
    depositCovers: snapshot.depositCovers,
    notIncluded: snapshot.notIncluded,
    priceAssumes: snapshot.priceAssumes,
    stagePayments: snapshot.stagePayments,
    validityDays: snapshot.validityDays,
    selectedCustomerId: snapshot.selectedCustomerId,
    activeQuoteId: snapshot.activeQuoteId,
    activeToken: snapshot.activeToken,
  });
}

export default function QuotesClient() {
  // London date, filled in after the page loads so the server and phone render the same thing.
  const todayLondon = useTodayIso();
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerIdParam = searchParams.get("customerId");

  const { user, isConfigured } = useAuth();
  const customers = useCustomerList();
  const savedQuotes = useQuoteList();
  const savedTemplates = useSavedQuoteTemplates();
  const invoices = useInvoiceList();
  const profile = useBusinessProfile();
  const ready = useClientReady();

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [appliedCustomerParam, setAppliedCustomerParam] = useState("");

  // Active Quote tracking (prevents duplicate re-saving)
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [sendMenuOpen, setSendMenuOpen] = useState(false);
  const [shareKind, setShareKind] = useState<"link" | "email" | null>(null);
  const [templateName, setTemplateName] = useState("");

  // Client Details
  const [clientName, setClientName] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");

  const [quoteTitle, setQuoteTitle] = useState("");
  const [notesInput, setNotesInput] = useState("");

  // Active Tab
  const [activeTab, setActiveTab] = useState<"items" | "calculator">("items");

  // Voice Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [speechInterim, setSpeechInterim] = useState("");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const appliedSpeechRef = useRef("");
  const interimRef = useRef("");
  const stoppedRef = useRef(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isExpanding, setIsExpanding] = useState(false);
  const [vatEnabled, setVatEnabled] = useState(DEFAULT_BUSINESS_PROFILE.vatRegistered === true);
  const [depositPercent, setDepositPercent] = useState(DEFAULT_BUSINESS_PROFILE.defaultDepositPercent ?? 20);
  const [depositCovers, setDepositCovers] = useState(DEFAULT_BUSINESS_PROFILE.defaultDepositCovers || "");
  const [notIncluded, setNotIncluded] = useState("");
  const [priceAssumes, setPriceAssumes] = useState("");
  const [stagePayments, setStagePayments] = useState<StageRow[]>([]);
  const [validityDays, setValidityDays] = useState(
    effectiveValidityDays(null, DEFAULT_BUSINESS_PROFILE.quoteValidityDays)
  );
  const [isAiDraft, setIsAiDraft] = useState(false);
  const [estimateOnly, setEstimateOnly] = useState(false);
  const [homeNotesApplied, setHomeNotesApplied] = useState(false);
  const [fromHome, setFromHome] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [historyVersion, setHistoryVersion] = useState<number | null>(null);

  // Line items
  const [items, setItems] = useState<LineItem[]>([]);
  const [choiceOptions, setChoiceOptions] = useState<QuoteOption[] | null>(null);
  const [writingTiers, setWritingTiers] = useState(false);
  const [choiceIndex, setChoiceIndex] = useState(0);
  const [appliedQuoteParam, setAppliedQuoteParam] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [ratesReadyFor, setRatesReadyFor] = useState("");
  const [recoveryOffer, setRecoveryOffer] = useState<Record<string, unknown> | null>(null);
  const [originalNotes, setOriginalNotes] = useState("");
  const [rateAsk, setRateAsk] = useState(false);
  const [hourlyDraft, setHourlyDraft] = useState<number | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [guestDemoApplied, setGuestDemoApplied] = useState(false);
  const [guestCarryNote, setGuestCarryNote] = useState(false);
  const [pricePickerOpen, setPricePickerOpen] = useState(false);
  const [discardAsk, setDiscardAsk] = useState(false);
  // Bumped when the tradesperson changes the lines, so a late AI reply cannot replace them.
  const editVersion = useRef(0);
  const requestSerial = useRef(0);
  const tierChangesRef = useRef<{ standard: string[]; better: string[]; premium: string[] } | null>(null);
  const lineSerial = useRef(0);
  const stageSerial = useRef(0);
  const nextStageKey = () => `stage-${++stageSerial.current}`;
  const asStageRows = (rows: StagePayment[] | undefined): StageRow[] =>
    (rows || []).map((stage) => ({ ...stage, key: nextStageKey() }));
  const ignoreAutosave = useRef(false);
  const baselineRef = useRef("");
  const cloudIdentity = useRef({ id: "", token: "" });
  const cloudPending = useRef(false);
  const userRef = useRef(user);
  const baselinedQuote = useRef("");
  const draftRef = useRef({
    items,
    choiceOptions,
    choiceIndex,
    vatEnabled,
    depositPercent,
    depositCovers,
    notIncluded,
    priceAssumes,
    stagePayments,
    validityDays,
    clientName,
    clientCompany,
    clientAddress,
    clientPhone,
    clientEmail,
    quoteTitle,
    notesInput,
    originalNotes,
    photos,
    selectedCustomerId,
    activeQuoteId,
    activeToken,
    cloudDraftId: null as string | null,
    cloudDraftToken: null as string | null,
  });
  const markDraftEdited = () => {
    editVersion.current += 1;
  };

  if (
    customerIdParam &&
    appliedCustomerParam !== customerIdParam &&
    customers.some((customer) => customer.id === customerIdParam)
  ) {
    const match = customers.find((customer) => customer.id === customerIdParam);
    if (match) {
      setAppliedCustomerParam(customerIdParam);
      setSelectedCustomerId(match.id);
      setClientName(match.name || "");
      setClientCompany(match.company || "");
      setClientAddress(match.address || "");
      setClientPhone(match.phone || "");
      setClientEmail(match.email || "");
    }
  }

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    tierChangesRef.current = null;
  }, [activeQuoteId]);

  if (ready && !homeNotesApplied) {
    const stored = readWorkingDraft(window.localStorage);
    const alreadySaved = Boolean(
      stored?.activeQuoteId && draftIsSaved(stored, getQuoteById(String(stored.activeQuoteId)))
    );
    if (alreadySaved) clearWorkingDraft(window.localStorage);
    const offer = !alreadySaved && shouldOfferRecovery(stored, searchParams.get("quote")) ? stored : null;
    setRecoveryOffer(offer);
    setDraftReady(true);
    setHomeNotesApplied(true);
    if (!offer) {
      const pending = sessionStorage.getItem(HOME_NOTES_KEY);
      if (pending) {
        setNotesInput(pending.slice(0, 2000));
        setFromHome(true);
      }
    }
  }

  useEffect(() => {
    if (!homeNotesApplied) return;
    try {
      // A recovered draft wins over homepage notes. The build flag is only
      // for the try-it page, so drop it here either way.
      if (!recoveryOffer) sessionStorage.removeItem(HOME_NOTES_KEY);
      sessionStorage.removeItem(HOME_NOTES_BUILD_KEY);
    } catch {
      // A private browser can refuse storage.
    }
  }, [homeNotesApplied, recoveryOffer]);

  useEffect(() => {
    if (!guestCarryNote) return;
    clearGuestDemoQuote(window.localStorage);
  }, [guestCarryNote]);

  useEffect(() => {
    const snapshot = {
      items,
      choiceOptions,
      choiceIndex,
      vatEnabled,
      depositPercent,
      depositCovers,
      notIncluded,
      priceAssumes,
      stagePayments,
      validityDays,
      clientName,
      clientCompany,
      clientAddress,
      clientPhone,
      clientEmail,
      quoteTitle,
      notesInput,
      originalNotes,
      photos,
      selectedCustomerId,
      activeQuoteId,
      activeToken,
      cloudDraftId: cloudIdentity.current.id || null,
      cloudDraftToken: cloudIdentity.current.token || null,
    };
    draftRef.current = snapshot;
    if (!draftReady || recoveryOffer) return;
    if (appliedQuoteParam && baselinedQuote.current !== appliedQuoteParam) {
      baselinedQuote.current = appliedQuoteParam;
      baselineRef.current = draftFingerprint(snapshot);
      return;
    }
    if (ignoreAutosave.current) {
      ignoreAutosave.current = false;
      baselineRef.current = draftFingerprint(snapshot);
      return;
    }
    if (!snapshotHasWork(snapshot) || draftFingerprint(snapshot) === baselineRef.current) return;
    if (activeQuoteId && draftIsSaved(snapshot, getQuoteById(activeQuoteId))) {
      // Just saved, or put back to how it was. A second copy would be offered back later.
      baselineRef.current = draftFingerprint(snapshot);
      clearWorkingDraft(window.localStorage);
      return;
    }

    const timer = window.setTimeout(() => {
      const saved = writeWorkingDraft(window.localStorage, draftRef.current, new Date().toISOString());
      if (saved?.cloudDraftId) {
        cloudIdentity.current = {
          id: String(saved.cloudDraftId),
          token: String(saved.cloudDraftToken || ""),
        };
      }
      const current = draftRef.current;
      const existing = current.activeQuoteId ? getQuoteById(current.activeQuoteId) : undefined;
      const online = navigator.onLine;
      const plan = cloudSyncPlan({
        online,
        signedIn: Boolean(userRef.current),
        snapshot: current,
        existingStatus: existing?.status,
        frozenHistory: Boolean(existing && quoteHasFrozenHistory(existing)),
      });
      if (plan === "wait") {
        cloudPending.current = true;
        return;
      }
      if (plan !== "sync") return;
      const withId = ensureCloudIdentity(current);
      cloudIdentity.current = {
        id: String(withId.cloudDraftId || ""),
        token: String(withId.cloudDraftToken || ""),
      };
      draftRef.current = {
        ...current,
        cloudDraftId: cloudIdentity.current.id || null,
        cloudDraftToken: cloudIdentity.current.token || null,
      };
      writeWorkingDraft(window.localStorage, draftRef.current, new Date().toISOString());
      const quote = toCloudDraftQuote(withId, todayInLondon());
      syncQuoteToCloud(quote as Quote).then((result) => {
        cloudPending.current = !result.ok;
      }).catch(() => {
        cloudPending.current = true;
      });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [
    draftReady,
    items,
    choiceOptions,
    choiceIndex,
    vatEnabled,
    depositPercent,
    depositCovers,
    notIncluded,
    priceAssumes,
    stagePayments,
    validityDays,
    clientName,
    clientCompany,
    clientAddress,
    clientPhone,
    clientEmail,
    quoteTitle,
    notesInput,
    originalNotes,
    photos,
    selectedCustomerId,
    activeQuoteId,
    activeToken,
    appliedQuoteParam,
    recoveryOffer,
  ]);

  useEffect(() => {
    const flushLocal = () => {
      if (recoveryOffer) return;
      const snapshot = draftRef.current;
      if (!snapshotHasWork(snapshot) || draftFingerprint(snapshot) === baselineRef.current) return;
      if (snapshot.activeQuoteId && draftIsSaved(snapshot, getQuoteById(snapshot.activeQuoteId))) return;
      writeWorkingDraft(window.localStorage, snapshot, new Date().toISOString());
    };
    const retryCloud = () => {
      if (!cloudPending.current || recoveryOffer || !userRef.current) return;
      const snapshot = draftRef.current;
      const existing = snapshot.activeQuoteId ? getQuoteById(snapshot.activeQuoteId) : undefined;
      if (cloudSyncPlan({ online: true, signedIn: true, snapshot, existingStatus: existing?.status, frozenHistory: Boolean(existing && quoteHasFrozenHistory(existing)) }) !== "sync") {
        return;
      }
      const withId = ensureCloudIdentity(snapshot);
      cloudIdentity.current = {
        id: String(withId.cloudDraftId || ""),
        token: String(withId.cloudDraftToken || ""),
      };
      draftRef.current = {
        ...snapshot,
        cloudDraftId: cloudIdentity.current.id || null,
        cloudDraftToken: cloudIdentity.current.token || null,
      };
      writeWorkingDraft(window.localStorage, draftRef.current, new Date().toISOString());
      const quote = toCloudDraftQuote(withId, todayInLondon());
      syncQuoteToCloud(quote as Quote).then((result) => {
        cloudPending.current = !result.ok;
      }).catch(() => {
        cloudPending.current = true;
      });
    };
    window.addEventListener("pagehide", flushLocal);
    window.addEventListener("online", retryCloud);
    return () => {
      window.removeEventListener("pagehide", flushLocal);
      window.removeEventListener("online", retryCloud);
    };
  }, [recoveryOffer]);

  useEffect(() => {
    if (!user || !draftReady || recoveryOffer) return;
    const snapshot = draftRef.current;
    if (!snapshotHasWork(snapshot) || draftFingerprint(snapshot) === baselineRef.current) return;
    const existing = snapshot.activeQuoteId ? getQuoteById(snapshot.activeQuoteId) : undefined;
    const plan = cloudSyncPlan({
      online: navigator.onLine,
      signedIn: true,
      snapshot,
      existingStatus: existing?.status,
      frozenHistory: Boolean(existing && quoteHasFrozenHistory(existing)),
    });
    if (plan === "wait") cloudPending.current = true;
    if (plan !== "sync") return;
    const withId = ensureCloudIdentity(snapshot);
    cloudIdentity.current = {
      id: String(withId.cloudDraftId || ""),
      token: String(withId.cloudDraftToken || ""),
    };
    draftRef.current = {
      ...snapshot,
      cloudDraftId: cloudIdentity.current.id || null,
      cloudDraftToken: cloudIdentity.current.token || null,
    };
    writeWorkingDraft(window.localStorage, draftRef.current, new Date().toISOString());
    const quote = toCloudDraftQuote(withId, todayInLondon());
    syncQuoteToCloud(quote as Quote).then((result) => {
      cloudPending.current = !result.ok;
    }).catch(() => {
      cloudPending.current = true;
    });
  }, [user, draftReady, recoveryOffer]);

  const quoteParam = searchParams.get("quote");
  if (ready && quoteParam && appliedQuoteParam !== quoteParam) {
    const quote = getQuoteById(quoteParam);
    if (quote) {
      setAppliedQuoteParam(quoteParam);
      setActiveQuoteId(quote.id);
      setActiveToken(quote.token);
      setSelectedCustomerId(quote.customerId || "");
      setClientName(quote.clientName);
      setClientCompany(quote.clientCompany || "");
      setClientAddress(quote.clientAddress);
      setClientPhone(quote.clientPhone || "");
      setClientEmail(quote.clientEmail || "");
      setQuoteTitle(quote.title);
      setNotesInput(quote.notes || "");
      setOriginalNotes("");
      setVatEnabled(quote.vatEnabled);
      setDepositPercent(quote.depositPercent);
      setDepositCovers(quote.depositCovers || "");
      setNotIncluded(quote.notIncluded || "");
      setPriceAssumes(quote.priceAssumes || "");
      setStagePayments(
        (quote.stagePayments || []).map((stage, index) => ({
          ...stage,
          key: `${quote.id}-stage-${index}`,
        }))
      );
      setValidityDays(effectiveValidityDays(quote, profile.quoteValidityDays));
      setPhotos(quote.photos || []);
      if (quote.options && quote.options.length > 1) {
        setChoiceOptions(quote.options);
        setChoiceIndex(0);
        setItems(quote.options[0].items);
      } else {
        setChoiceOptions(null);
        setItems(quote.items);
      }
    }
  }

  const rateStamp = `${profile.vatRegistered}:${profile.defaultDepositPercent}:${profile.quoteValidityDays}:${profile.defaultDepositCovers || ""}`;
  if (ratesReadyFor !== rateStamp) {
    setRatesReadyFor(rateStamp);
    const editingSaved = Boolean(quoteParam || activeQuoteId);
    if (!editingSaved) {
      setVatEnabled(profile.vatRegistered === true);
      setDepositPercent(profile.defaultDepositPercent ?? 20);
      setDepositCovers(profile.defaultDepositCovers || "");
      setValidityDays(effectiveValidityDays(null, profile.quoteValidityDays));
    }
  }

  if (
    typeof window !== "undefined" &&
    user &&
    draftReady &&
    ratesReadyFor &&
    !guestDemoApplied &&
    !recoveryOffer &&
    !quoteParam
  ) {
    const pending = readGuestDemoQuote(window.localStorage);
    const canTake = builderCanTakeGuestDemo({ items, activeQuoteId, clientName });
    if (!pending || !canTake) {
      setGuestDemoApplied(true);
    } else {
      const fields = guestDemoToBuilderFields(pending);
      setGuestDemoApplied(true);
      setQuoteTitle(fields.quoteTitle);
      setNotesInput(fields.notesInput);
      setOriginalNotes("");
      setItems(fields.items as LineItem[]);
      setChoiceOptions((fields.choiceOptions as QuoteOption[] | null) ?? null);
      setChoiceIndex(0);
      setVatEnabled(profile.vatRegistered === true);
      setDepositPercent(fields.depositPercent);
      setIsAiDraft(fields.aiPowered);
      setEstimateOnly(fields.estimateOnly);
      setGuestCarryNote(true);
    }
  }

  // Handle Customer Selection Dropdown
  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    if (!id) return;
    const match = customers.find((c) => c.id === id);
    if (match) {
      setClientName(match.name);
      setClientCompany(match.company ?? "");
      setClientAddress(match.address);
      setClientPhone(match.phone);
      setClientEmail(match.email);
      triggerToast(`Loaded customer details for ${match.name}`);
    }
  };

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMessage(null), msg.length > 80 ? 7000 : 4000);
  };

  // Initialize Speech Recognition cleanly without setState in effect
  useEffect(() => {
    if (typeof window !== "undefined") {
      const windowObj = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };

      const SpeechRec = windowObj.SpeechRecognition || windowObj.webkitSpeechRecognition;

      if (SpeechRec) {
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
          setSpeechInterim(next.interim);
          if (next.delta) {
            setNotesInput((prev) => appendSpokenText(prev, next.delta));
          }
        };

        recognition.onerror = () => {
          setIsRecording(false);
          setSpeechInterim("");
        };
        recognition.onend = () => {
          setIsRecording(false);
          setSpeechInterim("");
        };
        recognitionRef.current = recognition;
      }
    }
  }, []);

  // Toggle Voice Recording
  const handleToggleVoice = () => {
    if (!recognitionRef.current) {
      triggerToast("This phone can't use the microphone here. Type the job instead.");
      return;
    }

    if (isRecording) {
      // Keep the words still in grey. Abort so a late result is not added twice.
      const pending = interimRef.current;
      stoppedRef.current = true;
      if (recognitionRef.current.abort) recognitionRef.current.abort();
      else recognitionRef.current.stop();
      if (pending) setNotesInput((prev) => appendSpokenText(prev, pending));
      interimRef.current = "";
      setIsRecording(false);
      setSpeechInterim("");
      triggerToast("Stopped. Your words are in the notes.");
    } else {
      try {
        appliedSpeechRef.current = "";
        interimRef.current = "";
        stoppedRef.current = false;
        setSpeechInterim("");
        recognitionRef.current.start();
        setIsRecording(true);
        triggerToast("Listening... dictate your job notes clearly.");
      } catch {
        setIsRecording(false);
        setSpeechInterim("");
      }
    }
  };

  // Real Server-Side AI Scope Expander
  const handleExpandDescription = async () => {
    if (!notesInput.trim()) {
      triggerToast("Please dictate or enter job notes first.");
      return;
    }
    setIsExpanding(true);

    try {
      const res = await fetch("/api/quote/expand", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          notes: notesInput.trim(),
          title: quoteTitle.trim(),
          trade: profile.trade,
        }),
      });

      const data = await res.json();
      if (res.ok && data.scopeOfWork) {
        const previous = notesInput.trim();
        if (previous && previous !== String(data.scopeOfWork).trim()) {
          setOriginalNotes((current) => current || previous);
        }
        setNotesInput(data.scopeOfWork);
        if (data.title && !quoteTitle) setQuoteTitle(data.title);
        triggerToast(
          data.aiPowered
            ? "AI expanded your notes. Read them before you send the quote."
            : data.notice || "Kept your own words. Edit them before you send the quote."
        );
      } else {
        triggerToast(data.error || "Could not expand scope. Please try again.");
      }
    } catch {
      triggerToast("Could not reach the quote helper. Try again.");
    } finally {
      setIsExpanding(false);
    }
  };

  // Apply Template
  const handleSelectTemplate = (template: QuoteTemplate) => {
    markDraftEdited();
    setQuoteTitle(template.title);
    setNotesInput(template.notes);
    setItems(template.items.map((item) => ({ ...item, id: `${item.id}-${Date.now()}` })));
    setVatEnabled(profile.vatRegistered === true && template.vatEnabled === true);
    setChoiceOptions(null);
    setChoiceIndex(0);
    tierChangesRef.current = null;
    triggerToast(`Loaded "${template.name}" template.`);
  };

  const handleSaveTemplate = () => {
    const result = templateFromQuote(
      { title: quoteTitle, notes: notesInput, items, vatEnabled },
      templateName
    );
    if (!result.ok) {
      triggerToast(result.error);
      return;
    }
    saveQuoteTemplate(result.template);
    captureEvent("template_saved");
    setTemplateName("");
    triggerToast(`Saved “${result.template.name}” for next time.`);
  };

  // Load Sample Quote
  const handleLoadSample = () => {
    setClientName("Sarah Jenkins");
    setClientCompany("Private Homeowner");
    setClientAddress("24 Orchard Way, Bristol, BS8 4EJ");
    setClientPhone("+44 7911 123456");
    setClientEmail("sarah.jenkins@example.com");
    handleSelectTemplate(DEFAULT_QUOTE_TEMPLATES[0]);
  };

  // Apply Margin Calculator Values
  const handleApplyMarginFromCalc = (newItems: LineItem[]) => {
    markDraftEdited();
    setItems(newItems);
    setChoiceOptions(null);
    setChoiceIndex(0);
    tierChangesRef.current = null;
    setActiveTab("items");
    triggerToast("Labour, materials and markup are on the quote.");
  };

  const confirmHourlyRateAndBuild = () => {
    const rate = confirmedHourlyRate(hourlyDraft);
    if (rate == null) {
      triggerToast("Enter your hourly rate in pounds, then confirm it.");
      return;
    }
    const memory = getPricingMemory();
    savePricingMemory({
      ...memory,
      laborHourlyRate: rate,
      ratesSetByHand: true,
      updatedAt: new Date().toISOString(),
    });
    setRateAsk(false);
    void runGenerateAI();
  };

  // Real Server-Side AI Quote Generator
  const handleGenerateAI = async () => {
    if (!notesInput.trim()) {
      triggerToast("Please enter or dictate job notes first.");
      return;
    }
    if (needsHourlyRateConfirm(getPricingMemory())) {
      const memory = getPricingMemory();
      setHourlyDraft(memory.laborHourlyRate || 50);
      setRateAsk(true);
      triggerToast("Confirm your hourly rate before this quote is priced.");
      return;
    }
    await runGenerateAI();
  };

  const runGenerateAI = async () => {
    if (!notesInput.trim()) {
      triggerToast("Please enter or dictate job notes first.");
      return;
    }
    const requestId = ++requestSerial.current;
    const startedEdit = editVersion.current;
    tierChangesRef.current = null;
    setIsGenerating(true);

    try {
      const loadedPrices = user ? await loadPriceList() : { ok: true as const, items: [] };
      if (!loadedPrices.ok) {
        triggerToast("Could not load your price list, so this quote uses suggested prices. Try again in a moment.");
      }
      const rememberedRows = loadedPrices.ok ? loadedPrices.items : [];
      const photoCheck = validateAiPhotos(photos);
      if (!photoCheck.ok) {
        triggerToast(photoCheck.error);
        return;
      }
      const res = await fetch("/api/quote/generate", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          notes: notesInput.trim(),
          trade: profile.trade,
          vatRegistered: profile.vatRegistered === true,
          photos: photoCheck.photos.length > 0 ? photoCheck.photos : undefined,
          pricingMemory: pricingMemoryForQuote(getPricingMemory(), rememberedRows),
        }),
      });

      const data = await res.json();
      if (requestId !== requestSerial.current || startedEdit !== editVersion.current) {
        triggerToast("Kept the lines on screen. That suggestion was for an earlier version.");
        return;
      }
      if (res.ok && Array.isArray(data.items)) {
        const mappedItems: LineItem[] = data.items.map(
          (
            it: {
              type: "labor" | "material" | "service";
              description: string;
              quantity: number;
              unit: string;
              rate: number;
              usualPrice?: boolean;
              rateSource?: "list" | "settings";
            },
            idx: number
          ) => ({
            id: `ai-${Date.now()}-${idx}`,
            type: it.type,
            description: it.description,
            quantity: it.quantity,
            unit: it.unit,
            rate: it.rate,
            usualPrice: Boolean(it.usualPrice),
            rateSource: it.rateSource === "settings" || it.rateSource === "list" ? it.rateSource : undefined,
          })
        );

        setItems(mappedItems);
        setChoiceOptions(null);
        setChoiceIndex(0);
        tierChangesRef.current =
          data.aiPowered && data.tierChanges && Array.isArray(data.tierChanges.better) ? data.tierChanges : null;
        setIsAiDraft(true);
        setEstimateOnly(!data.aiPowered);
        if (data.title && !quoteTitle) setQuoteTitle(data.title);
        if (data.scopeOfWork) {
          const previous = notesInput.trim();
          if (previous && previous !== String(data.scopeOfWork).trim()) {
            setOriginalNotes((current) => current || previous);
          }
          setNotesInput(data.scopeOfWork);
        }
        if (data.suggestedDepositPercent) setDepositPercent(data.suggestedDepositPercent);

        const fromList = mappedItems.filter((item) => item.usualPrice).length;
        triggerToast(
          data.aiPowered
            ? fromList > 0
              ? fromList === 1
                ? "1 line is from your price list. Check the quantities before you send it."
                : `${fromList} lines are from your price list. Check the quantities before you send it.`
              : "Suggested prices are in. Change anything that does not look right before you send it."
            : data.notice ||
                "Rough estimate. Change every price before you send it."
        );
      } else {
        triggerToast(data.error || "Could not generate quote items.");
      }
    } catch {
      triggerToast("Could not reach the quote helper. Try again.");
    } finally {
      if (requestId === requestSerial.current) setIsGenerating(false);
    }
  };

  const handleAddItem = (type: "labor" | "material") => {
    markDraftEdited();
    const memory = getPricingMemory();
    const newItem: LineItem = {
      id: `line-${++lineSerial.current}`,
      type,
      description: type === "labor" ? "Labour hours" : "Materials / Fixtures",
      quantity: 1,
      unit: type === "labor" ? "hrs" : "unit",
      rate: type === "labor" ? memory.laborHourlyRate || 50 : 25,
      rateSource: type === "labor" ? "settings" : undefined,
    };
    setItems((current) => [...current, newItem]);
  };

  const handleAddCallOut = () => {
    const line = callOutLine(getPricingMemory());
    if (!line) return;
    markDraftEdited();
    const item: LineItem = {
      id: `line-${++lineSerial.current}`,
      type: "labor",
      description: line.description,
      quantity: line.quantity,
      unit: line.unit,
      rate: line.rate,
      rateSource: "settings",
    };
    setItems((current) => [...current, item]);
    triggerToast("Call-out fee added as a labour line.");
  };

  const handleUpdateItem = (id: string, field: keyof LineItem, value: string | number) => {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id || item[field] === value) return item;
        markDraftEdited();
        const clearsSource = field === "rate" || field === "description" || field === "unit";
        const next = {
          ...item,
          [field]: value,
          usualPrice: clearsSource ? false : item.usualPrice,
          rateSource: clearsSource ? undefined : item.rateSource,
        };
        if (field === "rate" && user) rememberLinePrice(next);
        return next;
      })
    );
  };

  const handleDeleteItem = (id: string) => {
    markDraftEdited();
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const openQuote = activeQuoteId ? savedQuotes.find((quote) => quote.id === activeQuoteId) : undefined;
  const quoteLocked = Boolean(openQuote && isQuoteLocked(openQuote));
  const acceptedHistory = openQuote ? versionsForQuote(openQuote) : [];
  const earlierVersions = acceptedHistory.filter(
    (snap) => !(quoteLocked && snap.version === quoteVersion(openQuote))
  );
  const shownHistory = earlierVersions.find((snap) => snap.version === historyVersion) || null;

  const handleNewVersion = () => {
    if (!openQuote || !quoteLocked) return;
    const next = createNextVersion(openQuote);
    if (!next) return;
    saveQuote(next);
    setHistoryVersion(null);
    triggerToast(
      `Version ${next.version} is ready to edit. Send it when the price is right. The customer has to accept it again.`
    );
  };
  const quoteInvoice = openQuote ? invoices.find((invoice) => invoice.quoteId === openQuote.id) : undefined;

  const handleCreateInvoice = () => {
    if (!openQuote || !canCreateInvoiceFromQuote(openQuote.status)) {
      triggerToast("Send the quote first, then create the invoice.");
      return;
    }
    try {
      const alreadyInvoiced = Boolean(quoteInvoice);
      const invoice = quoteInvoice ?? convertQuoteToInvoice(openQuote, false);
      if (!alreadyInvoiced) captureEvent("invoice_created");
      router.push(`/invoices/${invoice.id}`);
    } catch (error) {
      triggerToast(error instanceof Error ? error.message : "Could not create the invoice.");
    }
  };

  const showChoice = (index: number) => {
    setChoiceOptions((current) => {
      if (!current) return current;
      const next = current.slice();
      next[choiceIndex] = {
        ...next[choiceIndex],
        items,
        ...recalculateQuoteTotals(items, vatEnabled, depositPercent),
      };
      setItems(next[index]?.items || items);
      return next;
    });
    setChoiceIndex(index);
  };

  const suggestChoices = async () => {
    if (writingTiers) return;
    const draft = draftRef.current;
    // Standard is the lines as priced. When options are already showing, that is option one.
    const source = (draft.choiceOptions && draft.choiceIndex !== 0 ? draft.choiceOptions[0]?.items : null) || draft.items;
    if (source.length === 0) {
      triggerToast("Add a price or some job notes first.");
      return;
    }
    const context = {
      notes: draft.notesInput,
      trade: profile.trade,
      title: draft.quoteTitle,
      items: source,
    };

    // Better and Premium written for this job, each upgrade with its own price.
    let tierUpgrades: unknown = tierUpgradesFromOptions(draft.choiceOptions);
    if (!tierUpgrades && user) {
      const startedEdit = editVersion.current;
      setWritingTiers(true);
      try {
        const res = await fetch("/api/quote/tiers", {
          method: "POST",
          headers: await getAuthHeaders(),
          body: JSON.stringify({
            notes: draft.notesInput.trim(),
            title: draft.quoteTitle.trim(),
            trade: profile.trade,
            items: source.map((item) => ({
              type: item.type,
              description: item.description,
              quantity: Number(item.quantity) || 0,
              unit: item.unit,
              rate: Number(item.rate) || 0,
            })),
            pricingMemory: pricingMemoryForQuote(getPricingMemory(), []),
          }),
        });
        const data = await res.json().catch(() => null);
        if (startedEdit !== editVersion.current) {
          triggerToast("The quote changed while Better and Premium were being written. Tap Standard, Better, Premium again.");
          return;
        }
        if (res.ok && data?.aiPowered && data.tierUpgrades) tierUpgrades = data.tierUpgrades;
        else if (res.status === 429 && data?.error) triggerToast(data.error);
      } catch {
        // Keep going with the standard lists below.
      } finally {
        setWritingTiers(false);
      }
    }

    const kept = tierChangesFromOptions(draft.choiceOptions) || tierChangesRef.current;
    const next = buildChoiceOptions(source, draft.vatEnabled, draft.depositPercent, {
      ...context,
      tierChanges: kept,
      tierUpgrades,
    });
    if (next.length < 2) {
      triggerToast("Add a price or some job notes first.");
      return;
    }
    setItems(next[0].items as LineItem[]);
    setChoiceOptions(next as QuoteOption[]);
    setChoiceIndex(0);
    triggerToast(
      tierUpgrades
        ? "Better and Premium are written for this job, with a price on each upgrade. Check them before you send it."
        : "Three options are ready from the standard lists. Check each price before you send it."
    );
  };

  // Currency Calculations (rounded to pence)
  const subtotal = roundMoney(items.reduce((acc, curr) => acc + curr.quantity * curr.rate, 0));
  const vat = roundMoney(vatEnabled ? subtotal * 0.2 : 0);
  const total = roundMoney(subtotal + vat);
  const deposit = roundMoney((total * depositPercent) / 100);
  const paymentCheck = buildPaymentSchedule({
    total,
    depositPercent,
    depositCovers,
    stagePayments,
  });

  const publishQuote = async (intent: "issue" | "share" = "issue"): Promise<Quote | null> => {
    if (!hasBusinessName(profile.companyName)) {
      setShareNotice(BUSINESS_NAME_PROMPT);
      return null;
    }

    const draft = draftRef.current;
    const priced = quoteDraftForSave(draft);
    const paymentPreview = buildPaymentSchedule({
      total: priced.total,
      depositPercent: draft.depositPercent,
      depositCovers: draft.depositCovers,
      stagePayments: draft.stagePayments,
    });
    if (paymentPreview.overLimit) {
      setShareNotice(
        `Deposit and stage payments add up to ${paymentPreview.percentUsed}%. That is over 100%. Lower one of them. Whatever is left is the balance due on completion.`
      );
      return null;
    }
    if (!draft.clientName.trim() && priced.items.length === 0) {
      setShareNotice("Add a customer name or some prices before you save.");
      return null;
    }

    // Typing a name, mobile, or email on the quote keeps the Customers page up to date.
    let customerId = draft.selectedCustomerId || undefined;
    const customerPlan = customerForQuote({
      customers,
      selectedCustomerId: draft.selectedCustomerId,
      name: draft.clientName,
      company: draft.clientCompany,
      phone: draft.clientPhone,
      email: draft.clientEmail,
      address: draft.clientAddress,
    });
    if (customerPlan.action === "link") {
      customerId = customerPlan.customerId;
    } else if (customerPlan.action === "update" || customerPlan.action === "create") {
      const savedCustomer = saveCustomer(customerPlan.customer as Parameters<typeof saveCustomer>[0]);
      customerId = savedCustomer.id;
      if (customerPlan.action === "create") captureEvent("customer_created_from_quote");
    }
    if (customerId && customerId !== draft.selectedCustomerId) setSelectedCustomerId(customerId);

    const existing = draft.activeQuoteId ? getQuoteById(draft.activeQuoteId) : undefined;
    if (existing && isQuoteLocked(existing)) {
      setShareNotice(LOCKED_QUOTE_MESSAGE);
      return null;
    }
    const created = !existing;
    const status = intent === "share" ? statusAfterShare(existing?.status) : statusAfterIssue(existing?.status);
    const firstSend = intent === "share" && isFirstShare(existing?.status, status);
    const retireAutosaveId = autosaveRowToRetire(draft.cloudDraftId, draft.activeQuoteId);
    let saved = saveQuote({
      ...(draft.activeQuoteId ? { id: draft.activeQuoteId, token: draft.activeToken ?? undefined } : {}),
      sentAt: existing?.sentAt || (status === "Sent" ? new Date().toISOString() : undefined),
      viewCount: existing?.viewCount,
      firstViewedAt: existing?.firstViewedAt,
      lastViewedAt: existing?.lastViewedAt,
      reminderAfterDays: existing?.reminderAfterDays ?? 3,
      options: priced.options,
      selectedOptionId: existing?.selectedOptionId,
      customerId,
      clientName: draft.clientName.trim() || "Private Client",
      clientCompany: draft.clientCompany.trim() || undefined,
      clientAddress: draft.clientAddress.trim() || "Address to be confirmed",
      clientPhone: draft.clientPhone.trim() || undefined,
      clientEmail: draft.clientEmail.trim() || undefined,
      title: draft.quoteTitle.trim() || "Trade Works Specification",
      notes: draft.notesInput.trim(),
      photos: draft.photos,
      items: priced.items as LineItem[],
      subtotal: priced.subtotal,
      vatEnabled: draft.vatEnabled,
      vat: priced.vat,
      total: priced.total,
      depositPercent: draft.depositPercent,
      deposit: priced.deposit,
      depositCovers: draft.depositCovers,
      notIncluded: draft.notIncluded,
      priceAssumes: draft.priceAssumes,
      stagePayments: draft.stagePayments,
      validityDays: clampValidityDays(draft.validityDays) ?? undefined,
      version: existing?.version ?? 1,
      acceptedVersions: existing?.acceptedVersions,
      startWithinCancellation: existing?.startWithinCancellation,
      createdAt: existing?.createdAt,
      status,
    });
    if (created) captureEvent("quote_created", { ai_used: isAiDraft && !estimateOnly });

    setActiveQuoteId(saved.id);
    setActiveToken(saved.token);
    clearWorkingDraft(window.localStorage);
    cloudIdentity.current = { id: "", token: "" };
    ignoreAutosave.current = true;
    if (retireAutosaveId) {
      deleteQuote(retireAutosaveId);
      deleteCloudQuote(retireAutosaveId).catch(() => {});
    }

    if (!user) {
      setShareNotice(
        "Sign in before you share. The quote is saved on this phone only, so a customer who opens the link will see Quote not found."
      );
      return null;
    }
    if (!isConfigured) {
      setShareNotice("Online save is not set up on this site yet, so the customer link will not work.");
      return null;
    }

    const cloud = await Promise.race([
      syncQuoteToCloud(saved),
      new Promise<{ ok: false; error: string }>((resolve) => {
        window.setTimeout(() => {
          resolve({
            ok: false,
            error: "The online save is taking too long. Check the signal and try sharing again.",
          });
        }, 15000);
      }),
    ]);
    if (!cloud.ok) {
      setShareNotice(cloud.error);
      return null;
    }
    if (cloud.id && cloud.id !== saved.id) {
      const renamed = reassignStoredQuoteId(saved.id, cloud.id);
      if (renamed) {
        saved = renamed;
        setActiveQuoteId(saved.id);
      }
    }

    setShareNotice(null);
    if (firstSend) captureEvent("quote_sent");
    return saved;
  };

  const shareParamsFor = (saved: NonNullable<Awaited<ReturnType<typeof publishQuote>>>) => ({
    quoteId: saved.id,
    token: saved.token,
    clientName: saved.clientName || "there",
    clientPhone: saved.clientPhone,
    quoteTitle: saved.title,
    companyName: profile.companyName,
    contractorName: profile.ownerName,
    total: saved.total,
    deposit: saved.deposit,
    depositPercent: saved.depositPercent,
  });

  const shareByText = async () => {
    if (sharing) return;
    setSendMenuOpen(false);
    setSharing(true);
    try {
      const saved = await publishQuote("share");
      if (!saved) return;
      const params = shareParamsFor(saved);
      const siteOrigin = window.location.origin;
      navigator.clipboard.writeText(formatWhatsAppQuoteMessage(params, siteOrigin)).catch(() => {});
      window.location.href = getSmsShareUrl(params, siteOrigin);
      triggerToast("Text message is opening. The customer link is saved online.");
    } finally {
      setSharing(false);
    }
  };

  const shareOnWhatsApp = async () => {
    if (sharing) return;
    setSendMenuOpen(false);
    setSharing(true);
    try {
      const saved = await publishQuote("share");
      if (!saved) return;
      const siteOrigin = window.location.origin;
      const params = shareParamsFor(saved);
      const waUrl = getWhatsAppShareUrl(params, siteOrigin);
      const shareText = formatWhatsAppQuoteMessage(params, siteOrigin);
      navigator.clipboard.writeText(shareText).catch(() => {});
      window.open(waUrl, "_blank", "noopener,noreferrer");
      triggerToast("WhatsApp is opening. The customer link is saved online.");
    } finally {
      setSharing(false);
    }
  };

  const openCustomerLink = async () => {
    if (sharing) return;
    setSharing(true);
    setShareKind("link");
    try {
      const saved = await publishQuote("issue");
      if (!saved) return;
      window.open(`/q/${saved.token}`, "_blank", "noopener,noreferrer");
    } finally {
      setSharing(false);
      setShareKind(null);
    }
  };

  const sendByEmail = async () => {
    if (sharing) return;
    // Stop before saving if the customer's email looks like a slip (gamil.com).
    const emailFix = suggestEmailFix(clientEmail);
    if (emailFix) {
      triggerToast(`Check the customer's email. Did you mean ${emailFix}?`);
      const box = document.getElementById("client-email");
      box?.scrollIntoView({ behavior: "smooth", block: "center" });
      box?.focus();
      return;
    }
    setSharing(true);
    setShareKind("email");
    try {
      const saved = await publishQuote("issue");
      if (!saved) return;
      const siteOrigin = window.location.origin;
      const params = {
        quoteId: saved.id,
        token: saved.token,
        clientName: saved.clientName || "there",
        clientPhone: saved.clientPhone,
        quoteTitle: saved.title,
        companyName: profile.companyName,
        contractorName: profile.ownerName,
        total: saved.total,
        deposit: saved.deposit,
        depositPercent: saved.depositPercent,
      };
      const mailto = getEmailShareUrl(params, saved.clientEmail || "", siteOrigin);
      const opened = await openMailtoWithoutBlankTab(mailto);
      if (!opened) {
        const quoteUrl = `${siteOrigin}/q/${saved.token}`;
        navigator.clipboard.writeText(quoteUrl).catch(() => {});
        setShareNotice(`${EMAIL_APP_MISSING} The customer link is ${quoteUrl}`);
        return;
      }
      const shared = await publishQuote("share");
      if (!shared) return;
      triggerToast(
        saved.clientEmail
          ? "Your email app is opening with this quote."
          : "Your email app is opening. Add the customer’s email address there."
      );
    } finally {
      setSharing(false);
      setShareKind(null);
    }
  };

  const sendFollowUp = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const saved = await publishQuote("share");
      if (!saved) return;
      const siteOrigin = window.location.origin;
      const params = {
        quoteId: saved.id,
        token: saved.token,
        clientName: saved.clientName || "there",
        clientPhone: saved.clientPhone,
        quoteTitle: saved.title,
        companyName: profile.companyName,
        contractorName: profile.ownerName,
        total: saved.total,
        deposit: saved.deposit,
        depositPercent: saved.depositPercent,
      };
      const waFollowUpUrl = getWhatsAppFollowUpUrl(params, siteOrigin);
      const followUpText = formatWhatsAppFollowUpMessage(params, siteOrigin);
      navigator.clipboard.writeText(followUpText).catch(() => {});
      window.open(waFollowUpUrl, "_blank", "noopener,noreferrer");
      triggerToast("WhatsApp is opening with a follow-up.");
    } finally {
      setSharing(false);
    }
  };

  const saveAndIssue = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const saved = await publishQuote("issue");
      if (!saved) return;
      triggerToast("Quote saved online. It stays a draft until you share it.");
    } finally {
      setSharing(false);
    }
  };

  const applyRecovery = () => {
    const draft = recoveryOffer;
    if (!draft) return;
    cloudIdentity.current = {
      id: draft.cloudDraftId ? String(draft.cloudDraftId) : "",
      token: draft.cloudDraftToken ? String(draft.cloudDraftToken) : "",
    };
    setSelectedCustomerId(String(draft.selectedCustomerId || ""));
    setClientName(String(draft.clientName || ""));
    setClientCompany(String(draft.clientCompany || ""));
    setClientAddress(String(draft.clientAddress || ""));
    setClientPhone(String(draft.clientPhone || ""));
    setClientEmail(String(draft.clientEmail || ""));
    setQuoteTitle(String(draft.quoteTitle || ""));
    setNotesInput(String(draft.notesInput || ""));
    setOriginalNotes(String(draft.originalNotes || ""));
    setItems(Array.isArray(draft.items) ? (draft.items as LineItem[]) : []);
    setPhotos(Array.isArray(draft.photos) ? (draft.photos as string[]) : []);
    setChoiceOptions(Array.isArray(draft.choiceOptions) ? (draft.choiceOptions as QuoteOption[]) : null);
    setChoiceIndex(Number(draft.choiceIndex) || 0);
    setVatEnabled(Boolean(draft.vatEnabled));
    setDepositPercent(Number(draft.depositPercent) || 0);
    setDepositCovers(String(draft.depositCovers || ""));
    setNotIncluded(String(draft.notIncluded || ""));
    setPriceAssumes(String(draft.priceAssumes || ""));
    setStagePayments(asStageRows(Array.isArray(draft.stagePayments) ? (draft.stagePayments as StagePayment[]) : []));
    setValidityDays(effectiveValidityDays(draft, profile.quoteValidityDays));
    if (draft.activeQuoteId) {
      setActiveQuoteId(String(draft.activeQuoteId));
      setActiveToken(draft.activeToken ? String(draft.activeToken) : null);
    }
    ignoreAutosave.current = true;
    setRecoveryOffer(null);
    if (userRef.current) {
      const existing = draft.activeQuoteId ? getQuoteById(String(draft.activeQuoteId)) : undefined;
      const plan = cloudSyncPlan({
        online: navigator.onLine,
        signedIn: true,
        snapshot: draft,
        existingStatus: existing?.status,
        frozenHistory: Boolean(existing && quoteHasFrozenHistory(existing)),
      });
      if (plan === "sync") {
        const withId = ensureCloudIdentity(draft);
        const cloudQuote = toCloudDraftQuote(withId, todayInLondon());
        syncQuoteToCloud(cloudQuote as Quote).catch(() => {
          cloudPending.current = true;
        });
      } else if (plan === "wait") {
        cloudPending.current = true;
      }
    }
  };

  const performDiscard = () => {
    const pending = recoveryOffer;
    const snapshot = pending || draftRef.current;
    const activeId = snapshot.activeQuoteId ? String(snapshot.activeQuoteId) : "";
    const existing = activeId ? getQuoteById(activeId) : undefined;
    const plan = discardQuotePlan({
      activeQuoteId: activeId,
      activeStatus: existing?.status || "",
      cloudDraftId: snapshot.cloudDraftId || cloudIdentity.current.id,
      hasFrozenHistory: Boolean(existing && quoteHasFrozenHistory(existing)),
    });
    ignoreAutosave.current = true;
    cloudPending.current = false;
    cloudIdentity.current = { id: "", token: "" };
    const blank = {
      items: [] as LineItem[],
      choiceOptions: null as QuoteOption[] | null,
      choiceIndex: 0,
      vatEnabled,
      depositPercent,
      depositCovers: profile.defaultDepositCovers || "",
      notIncluded: "",
      priceAssumes: "",
      stagePayments: [] as StageRow[],
      validityDays,
      clientName: "",
      clientCompany: "",
      clientAddress: "",
      clientPhone: "",
      clientEmail: "",
      quoteTitle: "",
      notesInput: "",
      originalNotes: "",
      photos: [] as string[],
      selectedCustomerId: "",
      activeQuoteId: null as string | null,
      activeToken: null as string | null,
      cloudDraftId: null as string | null,
      cloudDraftToken: null as string | null,
    };
    draftRef.current = blank;
    baselineRef.current = draftFingerprint(blank);
    clearWorkingDraft(window.localStorage);
    sessionStorage.removeItem(HOME_NOTES_KEY);
    sessionStorage.removeItem(HOME_NOTES_BUILD_KEY);
    if (existing && quoteHasFrozenHistory(existing)) {
      const restored = restoreLatestAcceptance(existing);
      if (restored) saveQuote(restored);
    }
    for (const id of plan.deleteIds) deleteQuote(id);
    setSelectedCustomerId("");
    setClientName("");
    setClientCompany("");
    setClientAddress("");
    setClientPhone("");
    setClientEmail("");
    setQuoteTitle("");
    setNotesInput("");
    setOriginalNotes("");
    setItems([]);
    setPhotos([]);
    setChoiceOptions(null);
    setChoiceIndex(0);
    setDepositCovers(profile.defaultDepositCovers || "");
    setStagePayments([]);
    tierChangesRef.current = null;
    setActiveQuoteId(null);
    setActiveToken(null);
    setIsAiDraft(false);
    setEstimateOnly(false);
    setFromHome(false);
    setGuestCarryNote(false);
    setShareNotice(null);
    setPricePickerOpen(false);
    setRecoveryOffer(null);
    setDiscardAsk(false);
    setAppliedQuoteParam("");
    router.replace("/quotes");
    triggerToast("Quote discarded.");
  };

  const discardRecovery = () => {
    performDiscard();
  };

  const hasWorkInProgress = Boolean(
    openQuote ||
    recoveryOffer ||
    snapshotHasWork({ notesInput, quoteTitle, clientName, items, photos }) ||
    items.length > 0 ||
    total > 0
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 pb-44 sm:px-6 sm:py-10 lg:px-8 lg:pb-12">
      {/* Toast Alert */}
      {toastMessage && (
        // Foot of the screen: above the phone's save bar, and on the left of a wide screen, clear of the Quote Summary.
        <div
          role="status"
          className="pointer-events-none fixed inset-x-3 bottom-[calc(10.5rem+env(safe-area-inset-bottom,0px))] z-50 flex items-start gap-2.5 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-xl animate-in slide-in-from-bottom-2 lg:inset-x-auto lg:bottom-6 lg:left-6 lg:max-w-md"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            <FileText className="h-7 w-7 shrink-0 text-clay-700" />
            <span>{activeQuoteId ? "Quote" : "New quote"}</span>
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Type the job first. Then build the quote, or add prices you have already saved.
          </p>
          {!hasWorkInProgress && !recoveryOffer ? (
            <p className="mt-2 text-sm text-stone-600">
              Your draft is kept in this browser. If you leave and come back, use Recover.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {activeToken || activeQuoteId ? (
            <button
              type="button"
              onClick={openCustomerLink}
              disabled={sharing}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              <span>{shareKind === "link" ? "Opening customer link…" : `Customer link (${activeQuoteId})`}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
            >
              <span>Load Example Data</span>
            </button>
          )}

          {activeQuoteId && (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              #{activeQuoteId}
            </span>
          )}
          {openQuote && <QuoteFollowUp quote={openQuote} companyName={profile.companyName} alwaysOfferClose />}
        </div>
      </div>

      {guestCarryNote && (
        <div className="mt-4 rounded-2xl border border-clay-200 bg-clay-50 p-4">
          <p className="text-sm font-semibold text-ink">
            Your try-it quote is in the builder. Add your business name, then save it and send the link.
          </p>
          <button
            type="button"
            onClick={() => setGuestCarryNote(false)}
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-clay-700 px-4 font-bold text-white"
          >
            OK
          </button>
        </div>
      )}

      {recoveryOffer && (
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <p className="text-sm font-semibold text-amber-950 flex-1">
            You have an unsaved quote
            {recoveryOffer.clientName ? ` for ${String(recoveryOffer.clientName)}` : ""} from{" "}
            {recoveryWhenLabel(recoveryOffer.savedAt ? String(recoveryOffer.savedAt) : "")}. Recover it?
            {recoveryOffer.photosOmitted ? " Photos were too large to keep. Add them again." : ""}
          </p>
          <button
            type="button"
            onClick={applyRecovery}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-clay-700 px-4 font-bold text-white"
          >
            Recover
          </button>
          <button
            type="button"
            onClick={discardRecovery}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-amber-400 bg-white px-4 font-bold text-amber-950"
          >
            Discard
          </button>
        </div>
      )}

      <div id="job-notes-section" className="mt-6 bg-white p-5 sm:p-6 rounded-2xl border-2 border-clay-700 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
          <label htmlFor="job-notes" className="flex items-center gap-2 text-lg font-black text-slate-900">
            <Sparkles className="h-5 w-5 text-clay-700" />
            <span>What is the job?</span>
          </label>
          <button
            type="button"
            onClick={handleToggleVoice}
            className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 px-4 py-2.5 min-h-12 rounded-xl text-sm font-extrabold transition-all shadow-md active:scale-95 ${
              isRecording
                ? "bg-red-600 hover:bg-red-700 text-white ring-4 ring-red-400/50 shadow-red-500/25 animate-pulse"
                : "bg-clay-700 hover:bg-clay-800 text-white"
            }`}
            title="Speak your quote from your van"
          >
            {isRecording ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping shrink-0" />
                <MicOff className="w-4 h-4" />
                <span>Listening... (Tap to Finish)</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 text-amber-300" />
                <span>Tap and talk</span>
              </>
            )}
          </button>
        </div>
        <p className="mb-3 text-sm text-stone-600">Type it in your own words. For example, new boiler fit.</p>
        {fromHome && (
          <p className="mb-3 rounded-xl border border-clay-200 bg-clay-50 px-3 py-2 text-sm text-ink">
            Your notes are in the box. Tap Build the quote.
          </p>
        )}
        <SpeechGhostField
          id="job-notes"
          rows={4}
          value={notesInput}
          interim={speechInterim}
          onChange={setNotesInput}
          placeholder="New boiler fit"
          className="w-full min-w-0 min-h-28 rounded-xl border-2 border-slate-300 bg-white p-3.5 text-base font-medium text-slate-900 shadow-2xs focus-within:border-transparent focus-within:ring-2 focus-within:ring-clay-600"
          textareaClassName="min-h-24"
        />
        {originalNotes ? (
          <details className="mt-3 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
            <summary className="cursor-pointer text-sm font-bold text-stone-800">Your original notes</summary>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-stone-700">{originalNotes}</p>
          </details>
        ) : null}
        {isRecording && (
          <div className="mt-2.5 p-3 rounded-xl bg-red-50 border-2 border-red-200 text-xs text-red-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping shrink-0" />
              <span className="font-bold">Van Mic Active: Speak job scope, materials or days needed.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNotesInput("");
                setOriginalNotes("");
                setSpeechInterim("");
                triggerToast("Dictation cleared.");
              }}
              className="text-[11px] font-bold text-red-700 underline hover:text-red-900 shrink-0"
            >
              Clear
            </button>
          </div>
        )}
        <div className="mt-3 flex flex-col gap-2 border-t border-clay-100/80 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={handleExpandDescription}
              disabled={isExpanding || !notesInput.trim()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-sm font-bold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50 sm:w-auto"
            >
              {isExpanding ? (
                <Loader2 className="h-4 w-4 animate-spin text-amber-700" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4 text-amber-700" aria-hidden="true" />
              )}
              <span>{isExpanding ? "Writing the scope…" : "Expand to professional scope"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNotesInput("");
                setOriginalNotes("");
              }}
              className="inline-flex min-h-11 items-center justify-center gap-1 text-sm font-medium text-stone-600 hover:text-stone-900"
            >
              <RotateCcw className="h-4 w-4" /> Clear notes
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {photos.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <Camera className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {photos.length} photo{photos.length > 1 ? "s" : ""} included
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={handleGenerateAI}
              disabled={isGenerating || !notesInput.trim()}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-clay-700 px-4 py-2 text-base font-bold text-white shadow-md transition hover:bg-clay-800 active:scale-[0.98] disabled:opacity-50 sm:w-auto"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isGenerating ? "Building your quote…" : "Build the quote"}</span>
            </button>
          </div>
        </div>
        {rateAsk ? (
          <div className="mt-3 rounded-xl border-2 border-clay-700 bg-clay-50 p-4">
            <p className="text-sm font-black text-ink">Confirm your hourly rate before this quote is priced</p>
            <p className="mt-1 text-sm text-stone-700">
              The quote will use this rate for labour. Check it now, rather than after the prices appear.
            </p>
            <label htmlFor="confirm-hourly-rate" className="mt-3 mb-1 block text-sm font-bold text-slate-900">
              Hourly rate (£)
            </label>
            <NumberField
              id="confirm-hourly-rate"
              min={10}
              max={500}
              value={hourlyDraft}
              aria-label="Hourly rate in pounds"
              onValue={setHourlyDraft}
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-clay-700"
            />
            <p className="mt-2 text-xs text-stone-600">
              Not sure?{" "}
              <Link href="/day-rate-calculator" className="font-semibold text-clay-700 underline">
                Work it out on the day rate calculator
              </Link>
              . The calculator example is a starting point, not your rate.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={confirmHourlyRateAndBuild}
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-clay-700 px-4 text-base font-bold text-white"
              >
                Confirm rate and build the quote
              </button>
              <button
                type="button"
                onClick={() => setRateAsk(false)}
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-stone-800"
              >
                Not now
              </button>
            </div>
          </div>
        ) : null}
        {(isGenerating || isExpanding) && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 flex items-start gap-3 rounded-xl border border-clay-200 bg-white px-3 py-3 text-sm text-ink"
          >
            <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-clay-700" aria-hidden="true" />
            <div>
              <p className="font-bold">{isGenerating ? "Writing your new quote…" : "Writing the scope of work…"}</p>
              <p className="mt-0.5 text-stone-600">
                {isGenerating
                  ? "This can take up to a minute. The lines below change when it is ready."
                  : "This can take a few seconds. The scope box changes when it is ready."}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={() => setPricePickerOpen((open) => !open)}
          aria-expanded={pricePickerOpen}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-clay-700 px-3.5 text-base font-bold text-white shadow-sm"
        >
          <ListPlus className="h-5 w-5" aria-hidden="true" />
          Add from my price list
        </button>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Adds a saved price onto this quote. It does not open the page where you edit the list.
        </p>
        {pricePickerOpen ? (
          <PriceListPicker
            onClose={() => setPricePickerOpen(false)}
            onAddLines={(lines) => {
              markDraftEdited();
              setItems((current) => [
                ...current,
                ...lines.map((line) => ({ ...line, id: `line-${++lineSerial.current}` })),
              ]);
              setActiveTab("items");
              triggerToast(
                lines.length === 1 && lines[0].rateSource === "settings"
                  ? "Call-out fee added as a labour line."
                  : lines.length === 1
                    ? `Added ${lines[0].description} from your price list.`
                    : `Added ${lines.length} prices from your price list.`
              );
            }}
          />
        ) : null}
      </div>

      {hasWorkInProgress && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setDiscardAsk(true)}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-red-200 bg-white px-4 text-base font-bold text-red-800"
          >
            Discard quote
          </button>
        </div>
      )}

      {discardAsk ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="discard-quote-title"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
          >
            <h2 id="discard-quote-title" className="text-xl font-black text-ink">
              Discard this quote?
            </h2>
            <p className="mt-2 text-base leading-relaxed text-stone-700">
              {openQuote && openQuote.status !== "Draft"
                ? "The quote you already sent stays in your list. Anything you have not saved is thrown away, and it will not ask to recover it next time you sign in."
                : "This deletes the quote you have started. It will not ask you to recover it when you sign in again."}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={performDiscard}
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-red-700 px-4 text-base font-bold text-white"
              >
                Discard quote
              </button>
              <button
                type="button"
                onClick={() => setDiscardAsk(false)}
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 text-base font-bold text-ink"
              >
                Keep quote
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {openQuote && (quoteLocked || earlierVersions.length > 0) ? (
        <div
          data-quote-locked={quoteLocked ? "true" : "false"}
          className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-3"
        >
          {quoteLocked ? (
            <>
              <p className="text-base font-black text-emerald-950">{acceptanceLineForQuote(openQuote)}</p>
              {earlyStartLine(openQuote.startWithinCancellation) ? (
                <p className="text-sm font-semibold text-emerald-900">{earlyStartLine(openQuote.startWithinCancellation)}</p>
              ) : null}
              <p className="text-sm leading-relaxed text-emerald-950">{LOCKED_QUOTE_MESSAGE}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleNewVersion}
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-base font-bold text-white sm:w-auto"
                >
                  Create a new version
                </button>
                {canCreateInvoiceFromQuote(openQuote.status) ? (
                  <button
                    type="button"
                    onClick={handleCreateInvoice}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-emerald-300 bg-white px-4 text-base font-bold text-emerald-950 sm:w-auto"
                  >
                    {quoteInvoice ? `Open invoice ${quoteInvoice.number}` : "Create invoice"}
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <p className="text-sm font-semibold text-emerald-950">
              Version {quoteVersion(openQuote)} is not accepted yet. The customer has to accept it before it is agreed.
            </p>
          )}
          {earlierVersions.length > 0 ? (
            <div className="space-y-2">
              <h2 className="text-sm font-black text-emerald-950">Earlier versions</h2>
              {earlierVersions.map((snap) => (
                <button
                  key={snap.version}
                  type="button"
                  onClick={() => setHistoryVersion((current) => (current === snap.version ? null : snap.version))}
                  aria-expanded={historyVersion === snap.version}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white px-3 text-left text-sm font-semibold text-slate-800"
                >
                  <span>
                    Version {snap.version}: {acceptanceLine(snap)}
                    {snap.selectedOptionLabel ? ` · ${snap.selectedOptionLabel}` : ""}
                  </span>
                  <span className="shrink-0 tabular-nums">£{money(snap.total)}</span>
                </button>
              ))}
              {shownHistory ? (
                <div data-version-preview className="rounded-xl border border-emerald-200 bg-white p-3 text-sm text-slate-800">
                  <p className="font-bold">{acceptanceLine(shownHistory)}</p>
                  {earlyStartLine(shownHistory.startWithinCancellation) ? (
                    <p className="mt-1">{earlyStartLine(shownHistory.startWithinCancellation)}</p>
                  ) : null}
                  <ul className="mt-2 space-y-1">
                    {shownHistory.items.map((item) => (
                      <li key={`${shownHistory.version}-${item.id}-${item.description}`}>
                        {item.description} · {item.quantity} {item.unit} · £{money(item.quantity * item.rate)}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 font-bold">
                    VAT £{money(shownHistory.vat)} · Deposit £{money(shownHistory.deposit)} · Total £{money(shownHistory.total)}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 1. Quick Quote Templates Selector Bar */}
      {!quoteLocked ? (
      <QuoteTemplatesBar
        onSelectTemplate={handleSelectTemplate}
        savedTemplates={savedTemplates.map((template) => ({
          id: template.id,
          name: template.name,
          category: "Yours",
          title: template.title,
          notes: template.notes,
          items: template.items,
          vatEnabled: template.vatEnabled,
        }))}
        onDeleteSaved={deleteQuoteTemplate}
      />
      ) : null}

      <fieldset disabled={quoteLocked} className="mt-6 grid min-w-0 grid-cols-1 items-start gap-8 border-0 p-0 disabled:opacity-70 lg:grid-cols-12">
        {/* Left Column: Input, Voice & Editor (7 cols) */}
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* Real Customer Selector Bar */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="customer-record" className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <User className="h-4 w-4 text-clay-700" />
                <span>Customer, if you already have them</span>
              </label>
              <Link
                href="/customers"
                className="inline-flex min-h-11 items-center text-xs font-semibold text-clay-800 underline"
              >
                + New Customer
              </Link>
            </div>

            <select
              id="customer-record"
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-clay-700"
            >
              <option value="">-- Select from Customer Directory (or enter custom) --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.company ? `(${c.company})` : ""} — {c.address}
                </option>
              ))}
            </select>
          </div>

          {/* Job Site & Inspection Photos Uploader */}
          <SitePhotosUploader photos={photos} onChange={setPhotos} />
          <p className="text-xs text-stone-600">
            {user ? "Photos are saved with the quote." : "Photos stay on this phone until you sign in."}
            {photos.length > 0 ? ` ${photos.length} photo${photos.length > 1 ? "s" : ""} added.` : ""}
          </p>

          {/* Mode Switcher Tabs */}
          <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab("items")}
              className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition ${
                activeTab === "items"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Wrench className="h-4 w-4 shrink-0" />
              <span className="text-left leading-tight">
                Lines
                <span className="mt-0.5 block text-[11px] font-semibold opacity-80">{items.length} items</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("calculator")}
              className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition ${
                activeTab === "calculator"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Calculator className="h-4 w-4 shrink-0" />
              <span className="text-left leading-tight">Margin</span>
            </button>
          </div>

          {/* TAB 1: Itemised breakdown */}
          {activeTab === "items" ? (
            <div className="space-y-6">
              {/* Client & Project Details */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <User className="w-4 h-4 text-slate-500" />
                  <span>Client & Project Details</span>
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="project-title" className="mb-1 block text-xs font-semibold text-slate-700">
                      Project Title
                    </label>
                    <input
                      id="project-title"
                      type="text"
                      placeholder="e.g. Garden Wall Construction"
                      value={quoteTitle}
                      onChange={(e) => setQuoteTitle(e.target.value)}
                      className="min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-clay-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="client-name" className="mb-1 block text-xs font-semibold text-slate-700">
                      Client Name
                    </label>
                    <input
                      id="client-name"
                      type="text"
                      placeholder="e.g. John Doe"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-clay-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="client-phone" className="mb-1 block text-xs font-semibold text-slate-700">
                      Customer mobile
                    </label>
                    <input
                      id="client-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      placeholder="e.g. 07700 900123"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-clay-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="client-email" className="mb-1 block text-xs font-semibold text-slate-700">
                      Customer email <span className="font-normal text-slate-500">(optional)</span>
                    </label>
                    <input
                      id="client-email"
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      placeholder="e.g. jane@example.com"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      aria-describedby={suggestEmailFix(clientEmail) ? "client-email-typo" : undefined}
                      className="min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-clay-700"
                    />
                    <EmailTypoHint id="client-email-typo" email={clientEmail} onFix={setClientEmail} />
                    <p className="mt-1 text-xs text-slate-500">Saved to Customers when you save or send.</p>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="client-address" className="mb-1 block text-xs font-semibold text-slate-700">
                      Site / Property Address
                    </label>
                    <input
                      id="client-address"
                      type="text"
                      placeholder="e.g. 15 High Street, Bristol"
                      value={clientAddress}
                      onChange={(e) => setClientAddress(e.target.value)}
                      className="min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-clay-700"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setChoiceOptions(null);
                    }}
                    className={`min-h-11 rounded-xl px-3 py-2 text-sm font-bold ${
                      choiceOptions ? "bg-stone-100 text-stone-700" : "bg-clay-700 text-white"
                    }`}
                  >
                    One price
                  </button>
                  <button
                    type="button"
                    onClick={() => void suggestChoices()}
                    disabled={writingTiers}
                    aria-busy={writingTiers}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold disabled:cursor-wait ${
                      choiceOptions ? "bg-clay-700 text-white" : "bg-stone-100 text-stone-800"
                    }`}
                  >
                    {writingTiers && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {writingTiers ? "Writing Better and Premium…" : "Standard, Better, Premium"}
                  </button>
                </div>
                {writingTiers && (
                  <p role="status" className="mt-2 text-sm text-stone-600">
                    Writing upgrades for this job and pricing each one. This takes a few seconds.
                  </p>
                )}
                {choiceOptions && (
                  <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
                    {choiceOptions.map((option, index) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => showChoice(index)}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left ${
                          index === choiceIndex ? "border-clay-700 bg-clay-50" : "border-stone-200"
                        }`}
                      >
                        <span className="block text-sm font-bold">{option.label}</span>
                        <span className="text-xs text-stone-600">
                          £{money(recalculateQuoteTotals(index === choiceIndex ? items : option.items, vatEnabled, depositPercent).total)}
                          {tierPriceCaption(vatEnabled) ? ` ${tierPriceCaption(vatEnabled)}` : ""}
                        </span>
                        <TierChangeList label={option.label} changes={option.changes} upgrades={option.upgrades} items={choiceOptions[0]?.items || items} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Modular Line Item Editor */}
              <LineItemEditor
                items={items}
                jobNotes={originalNotes || notesInput}
                onAddItem={handleAddItem}
                onAddCallOut={handleAddCallOut}
                onAddPrice={(line) => {
                  markDraftEdited();
                  setItems((current) => [...current, { ...line, id: `line-${++lineSerial.current}` }]);
                  triggerToast(`Added ${line.description} from your price list.`);
                }}
                onBrowsePrices={() => {
                  setPricePickerOpen(true);
                  window.setTimeout(() => {
                    document.getElementById("quote-price-picker")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 50);
                }}
                onUpdateItem={handleUpdateItem}
                onDeleteItem={handleDeleteItem}
                isAiDraft={isAiDraft}
                estimateOnly={estimateOnly}
                onAcknowledgeAiDraft={() => setIsAiDraft(false)}
              />

              <ScopeNotes
                notIncluded={notIncluded}
                priceAssumes={priceAssumes}
                disabled={quoteLocked}
                onNotIncluded={(value) => {
                  markDraftEdited();
                  setNotIncluded(value);
                }}
                onPriceAssumes={(value) => {
                  markDraftEdited();
                  setPriceAssumes(value);
                }}
              />
            </div>
          ) : (
            /* TAB 2: Modular Margin Calculator */
            <MarginCalculator onApply={handleApplyMarginFromCalc} />
          )}
        </div>

        {/* Right Column: Live Quote Card & Persistence Actions (5 cols) */}
        <div className="min-w-0 space-y-6 lg:sticky lg:top-20 lg:col-span-5">
          <div className="bg-white rounded-2xl border-2 border-slate-800 shadow-xl overflow-hidden">
            {/* Header */}
            <div className="bg-slate-900 text-white p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase font-extrabold tracking-widest text-clay-300">
                  Quote Summary
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                  {todayLondon}
                </span>
              </div>
              <h3 className="text-xl font-black mt-1 text-white">{quoteTitle || "Untitled Quote"}</h3>
              <p className="text-xs text-slate-400 mt-1">
                Prepared for {clientName || "Client"} {clientCompany ? `(${clientCompany})` : ""}
              </p>
            </div>

            {/* Financials & Toggles */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="space-y-2.5 text-sm text-slate-600 pb-4 border-b border-slate-200">
                <label className="flex min-h-11 cursor-pointer select-none items-center gap-2 text-sm font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={vatEnabled}
                    onChange={(e) => setVatEnabled(e.target.checked)}
                    className="h-5 w-5 rounded text-clay-700 focus:ring-clay-600"
                  />
                  <span>Charge 20% VAT</span>
                </label>
                <p className="text-xs text-slate-500">
                  {vatEnabled
                    ? "Line prices are excluding VAT. This follows VAT registered in Settings, and you can change it for this quote."
                    : "No VAT is added on this quote. The total is what the customer pays. This follows VAT registered in Settings, and you can change it for this quote."}
                </p>
                <VatTotals
                  items={items}
                  subtotal={subtotal}
                  vat={vat}
                  total={total}
                  vatEnabled={vatEnabled}
                  vatNumber={profile.vatNumber}
                  businessRegistered={profile.vatRegistered}
                  totalClassName="text-3xl font-black tabular-nums text-ink sm:text-4xl"
                />

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span>To book the job</span>
                    <select
                      aria-label="Percent of the total to pay to book"
                      value={depositPercent}
                      onChange={(e) => setDepositPercent(parseInt(e.target.value))}
                      className="min-h-11 rounded-lg bg-slate-100 px-2 text-sm font-semibold"
                    >
                      <option value={0}>0% of the total</option>
                      <option value={10}>10% of the total</option>
                      <option value={20}>20% of the total</option>
                      <option value={25}>25% of the total</option>
                      <option value={50}>50% of the total</option>
                    </select>
                  </div>
                  <span className="font-semibold tabular-nums text-emerald-800">£{money(deposit)}</span>
                </div>
                <p className="text-[11px] leading-snug text-slate-500">
                  {vatEnabled
                    ? "This percent is of the total, including VAT. It is not the VAT rate."
                    : "This percent is of the total. It is not the VAT rate."}
                </p>

                <div className="space-y-1.5 pt-1">
                  <label htmlFor="deposit-covers" className="text-xs">
                    Deposit covers
                  </label>
                  <input
                    id="deposit-covers"
                    value={depositCovers}
                    maxLength={DEPOSIT_COVERS_MAX}
                    onChange={(event) => setDepositCovers(event.target.value.slice(0, DEPOSIT_COVERS_MAX))}
                    placeholder="Materials and first-week labour"
                    className="min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-base"
                  />
                  <p className="text-[11px] leading-snug text-slate-500">
                    Optional. New quotes start with the wording from Settings.
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold text-slate-700">Stage payments</p>
                  <p className="text-[11px] leading-snug text-slate-500">
                    Optional. Each one is a share of this quote. The same percentages are used for Standard, Better, and Premium.
                  </p>
                  {stagePayments.map((stage, index) => {
                    const rowAmount = buildPaymentSchedule({
                      total,
                      depositPercent,
                      stagePayments: [stage],
                    }).stages[0]?.amount ?? 0;
                    return (
                      <div key={stage.key} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                        <input
                          aria-label={`Stage ${index + 1} name`}
                          value={stage.label}
                          onChange={(event) => {
                            const label = event.target.value.slice(0, 80);
                            setStagePayments((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, label } : row)));
                          }}
                          placeholder="First fix"
                          className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base"
                        />
                        <div className="flex items-center gap-2">
                          <NumberField
                            aria-label={`Stage ${index + 1} percent of the total`}
                            decimal
                            min={0}
                            max={100}
                            value={stage.percent}
                            onValue={(next) => {
                              setStagePayments((rows) =>
                                rows.map((row, rowIndex) => (rowIndex === index ? { ...row, percent: next ?? 0 } : row))
                              );
                            }}
                            className="min-h-11 w-20 rounded-lg border border-slate-200 bg-white px-2 text-center text-base font-semibold tabular-nums"
                          />
                          <span className="text-xs font-semibold text-slate-600">%</span>
                          <span className="ml-auto text-sm font-semibold tabular-nums text-ink">£{money(rowAmount)}</span>
                          <button
                            type="button"
                            aria-label={`Remove stage ${index + 1}`}
                            onClick={() => setStagePayments((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <input
                          aria-label={`Stage ${index + 1} when it is due`}
                          value={stage.due}
                          onChange={(event) => {
                            const due = event.target.value.slice(0, 120);
                            setStagePayments((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, due } : row)));
                          }}
                          placeholder="When first fix is complete"
                          className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base"
                        />
                      </div>
                    );
                  })}
                  {stagePayments.length < MAX_STAGE_PAYMENTS ? (
                    <button
                      type="button"
                      onClick={() => setStagePayments((rows) => [...rows, { key: nextStageKey(), label: "", percent: 0, due: "" }])}
                      className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800"
                    >
                      Add a stage payment
                    </button>
                  ) : null}
                  {paymentCheck.overLimit ? (
                    <p role="alert" className="text-sm font-semibold text-rose-800">
                      Deposit and stage payments add up to {paymentCheck.percentUsed}%. That is over 100%. Lower one of them. Whatever is left is the balance due on completion.
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-slate-700">
                      Balance due on completion: £{money(paymentCheck.balanceAmount)} ({paymentCheck.balancePercent}%)
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <label htmlFor="quote-validity-days" className="text-xs">
                    Prices valid for
                  </label>
                  <div className="flex items-center gap-1.5 text-xs">
                    <NumberField
                      id="quote-validity-days"
                      decimal={false}
                      value={validityDays}
                      min={QUOTE_VALIDITY_MIN_DAYS}
                      max={QUOTE_VALIDITY_MAX_DAYS}
                      emptyAs={effectiveValidityDays(null, profile.quoteValidityDays)}
                      onValue={(next) => {
                        const days = clampValidityDays(next);
                        if (days !== null) setValidityDays(days);
                      }}
                      className="min-h-11 w-16 rounded-lg bg-slate-100 px-2 text-center text-sm font-semibold tabular-nums"
                    />
                    <span>days</span>
                  </div>
                </div>
              </div>

              {/* Delivery & Persistence Actions */}
              <div id="quote-share" className="pt-4 space-y-2.5">
                {ready && !hasBusinessName(profile.companyName) && <BusinessNamePrompt />}
                <button
                  type="button"
                  onClick={saveAndIssue}
                  disabled={sharing}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white shadow-md transition hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{activeQuoteId ? "Update & Issue Quote" : "Save & Issue Quote to Client"}</span>
                </button>

                {openQuote && canCreateInvoiceFromQuote(openQuote.status) && (
                  <button
                    type="button"
                    onClick={handleCreateInvoice}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-clay-700 px-4 py-3 font-bold text-white"
                  >
                    <ReceiptPoundSterling className="h-4 w-4" />
                    <span>{quoteInvoice ? `Open invoice ${quoteInvoice.number}` : "Create invoice"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={shareOnWhatsApp}
                  disabled={sharing}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm font-extrabold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
                >
                  <Share2 className="h-4 w-4 text-emerald-700" />
                  <span>Share on WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={shareByText}
                  disabled={sharing}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm font-extrabold text-ink hover:bg-stone-50 disabled:opacity-60"
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>Send by text</span>
                </button>

                <button
                  type="button"
                  onClick={sendByEmail}
                  disabled={sharing}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm font-extrabold text-ink hover:bg-stone-50 disabled:opacity-60"
                >
                  <Mail className="h-4 w-4" />
                  <span>{shareKind === "email" ? "Opening email…" : "Send by email"}</span>
                </button>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={openCustomerLink}
                    disabled={sharing}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-200 disabled:opacity-60"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{shareKind === "link" ? "Opening customer link…" : "Customer link"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={sendFollowUp}
                    disabled={sharing}
                    className="flex min-h-11 items-center justify-center gap-1.5 bg-clay-50 hover:bg-clay-100 text-clay-800 border border-clay-200 font-semibold py-2 px-3 rounded-xl text-xs transition sm:col-span-2 disabled:opacity-60"
                    title="Send a polite follow-up if the customer has not replied"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-clay-700" />
                    <span>Send a polite follow-up (WhatsApp)</span>
                  </button>
                </div>

                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <label htmlFor="template-name" className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Save these lines as a template
                  </label>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="template-name"
                      value={templateName}
                      onChange={(event) => setTemplateName(event.target.value)}
                      placeholder="Template name, e.g. Boiler swap"
                      className="min-h-12 flex-1 rounded-xl border border-stone-300 bg-white px-3"
                    />
                    <button
                      type="button"
                      onClick={handleSaveTemplate}
                      className="inline-flex min-h-12 items-center justify-center rounded-xl border border-clay-200 bg-white px-4 text-sm font-bold text-clay-800"
                    >
                      Save template
                    </button>
                  </div>
                </div>

                {shareNotice && shareNotice !== BUSINESS_NAME_PROMPT && !(user && /sign in/i.test(shareNotice)) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                    <p>{shareNotice}</p>
                    {!user && /sign in/i.test(shareNotice) && (
                      <Link href="/login" className="mt-2 inline-flex min-h-11 items-center font-bold text-clay-800 underline">
                        Sign in
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {/* Note */}
              {ready && !user ? (
              <div className="p-3 bg-clay-50/70 border border-clay-200/60 rounded-xl flex items-start gap-2 text-xs text-clay-800">
                <HelpCircle className="w-4 h-4 text-clay-700 shrink-0 mt-0.5" />
                <span>
                  Sign in before you share. The customer then gets a private link they can open and accept on their phone.
                </span>
              </div>
              ) : null}
            </div>
          </div>
        </div>
      </fieldset>

      {savedQuotes.length > 0 ? (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4" aria-labelledby="saved-quotes-heading">
          <h2 id="saved-quotes-heading" className="text-lg font-black text-ink">
            Your quotes
          </h2>
          <p className="mt-1 text-sm text-stone-600">Open one, or delete a draft you do not want.</p>
          <ul className="mt-3 space-y-3">
            {savedQuotes.map((quote) => (
              <li key={quote.id} className="rounded-xl border border-stone-200 p-3">
                <p className="text-base font-bold text-ink break-words">{quote.title || "Untitled quote"}</p>
                <p className="text-sm text-stone-600">
                  {quote.clientName || "No customer"} · {quote.status} · £{money(quote.total)}
                </p>
                {acceptanceLineForQuote(quote) ? (
                  <p className="mt-1 text-sm font-semibold text-emerald-800">{acceptanceLineForQuote(quote)}</p>
                ) : null}
                {earlyStartLine(quote.startWithinCancellation) ? (
                  <p className="text-sm text-stone-700">{earlyStartLine(quote.startWithinCancellation)}</p>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/quotes?quote=${quote.id}`}
                    className="inline-flex min-h-11 items-center rounded-xl bg-slate-100 px-3 text-sm font-bold text-slate-800"
                  >
                    Open
                  </Link>
                  {quote.status === "Draft" && !quoteHasFrozenHistory(quote) ? (
                    <DeleteDraftQuote
                      id={quote.id}
                      name={quote.title}
                      onDeleted={() => {
                        if (activeQuoteId === quote.id) performDiscard();
                      }}
                    />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {shareNotice && !(user && /sign in/i.test(shareNotice)) && (
        <div className="fixed bottom-[calc(10.5rem+env(safe-area-inset-bottom,0px))] left-3 right-3 z-40 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 shadow-lg lg:hidden">
          {shareNotice === BUSINESS_NAME_PROMPT ? (
            <BusinessNamePrompt className="border-0 bg-transparent p-0" />
          ) : (
            <p>{shareNotice}</p>
          )}
          {shareNotice !== BUSINESS_NAME_PROMPT && !user && /sign in/i.test(shareNotice) && (
            <Link href="/login" className="mt-2 inline-flex min-h-11 items-center font-bold text-clay-800 underline">
              Sign in
            </Link>
          )}
        </div>
      )}

      {hasWorkInProgress && sendMenuOpen && (
        <div
          id="quick-send-menu"
          className="fixed inset-x-3 bottom-[calc(8.75rem+env(safe-area-inset-bottom,0px))] z-50 space-y-2 rounded-2xl border border-slate-700 bg-slate-900 p-3 shadow-2xl lg:hidden"
        >
          <p className="px-1 text-xs font-bold text-slate-300">Saves the quote and sends the customer link</p>
          <button
            type="button"
            onClick={shareOnWhatsApp}
            disabled={sharing}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-base font-extrabold text-white active:scale-[0.98] disabled:opacity-60"
          >
            <Share2 className="h-5 w-5" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={shareByText}
            disabled={sharing}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-base font-extrabold text-slate-900 active:scale-[0.98] disabled:opacity-60"
          >
            <MessageSquare className="h-5 w-5" />
            <span>Text message</span>
          </button>
          <button
            type="button"
            onClick={() => setSendMenuOpen(false)}
            className="flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-bold text-slate-300"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Mobile Sticky Summary & Fast Action Bar (lg:hidden) */}
      {hasWorkInProgress && (
        <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] z-40 flex w-full max-w-[100vw] items-center justify-between gap-1 overflow-hidden border-t-2 border-slate-800 bg-slate-950/95 px-2.5 py-2 text-white shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md sm:gap-2 sm:px-3 sm:py-2.5 lg:hidden">
          <div className="flex shrink-0 flex-col justify-center pr-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
              {vatPresentation({ vatEnabled, businessRegistered: profile.vatRegistered }).totalLabel}
            </span>
            <span className="text-lg font-black tabular-nums text-white sm:text-xl">£{money(total)}</span>
            <span className="text-[10px] font-bold text-amber-200 whitespace-nowrap sm:text-[11px]">
              Deposit £{money(deposit)} ({depositPercent}%)
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {quoteLocked ? (
              <button
                type="button"
                onClick={handleNewVersion}
                className="inline-flex h-11 items-center rounded-xl bg-white px-3 text-xs font-extrabold text-slate-900"
              >
                New version
              </button>
            ) : (
            <>
            <button
              type="button"
              onClick={saveAndIssue}
              disabled={sharing}
              className="inline-flex h-10 items-center gap-1 rounded-xl bg-clay-700 px-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-clay-800 active:scale-95 disabled:opacity-60 sm:h-11 sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <Save className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => setSendMenuOpen((open) => !open)}
              disabled={sharing}
              aria-expanded={sendMenuOpen}
              aria-controls="quick-send-menu"
              className="inline-flex h-10 items-center gap-1 rounded-xl bg-emerald-600 px-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60 sm:h-11 sm:gap-1.5 sm:px-3 sm:text-sm"
            >
              <Share2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Send</span>
            </button>
            </>
            )}

            <button
              type="button"
              onClick={() => {
                document.getElementById("quote-share")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 transition hover:bg-slate-700 hover:text-white sm:h-11 sm:w-11"
              aria-label="Jump to save and share"
              title="Preview & Share"
            >
              <Eye className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setDiscardAsk(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/40 bg-red-950/40 text-red-300 transition hover:bg-red-900/60 hover:text-red-100 active:scale-95 sm:h-11 sm:w-11"
              aria-label="Discard quote"
              title="Discard quote"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
