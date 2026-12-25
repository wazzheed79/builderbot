"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Phone,
  Mail,
  Globe,
  CreditCard,
  ShieldCheck,
  FileText,
  Save,
  CheckCircle2,
  Plus,
  Trash2,
  AlertTriangle,
  RotateCcw,
  Upload,
  Sparkles,
  Star,
} from "lucide-react";
import {
  BusinessProfile,
  DEFAULT_BUSINESS_PROFILE,
  getBusinessProfile,
  saveBusinessProfile,
  fillInvoicePaymentDetails,
  PricingMemory,
  getPricingMemory,
  roundMoney,
  savePricingMemory,
} from "@/lib/storage";
import NumberField from "@/components/NumberField";
import { useAuth } from "@/components/AuthProvider";
import { parseUkVatNumber } from "@/lib/vat.mjs";
import { brand } from "@/lib/brand.mjs";
import {
  CANCELLATION_NOT_ADVICE,
  CANCELLATION_STATEMENT,
  CANCELLATION_TERMS,
  EARLY_START_LABEL,
} from "@/lib/quote-version.mjs";
import EmailTypoHint from "@/components/EmailTypoHint";
import { cleanReviewUrl } from "@/lib/review-request.mjs";

export default function SettingsPage() {
  const [profile, setProfile] = useState<BusinessProfile>(() => getBusinessProfile());
  const [pricingMemory, setPricingMemory] = useState<PricingMemory>(() => getPricingMemory());
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newAccreditation, setNewAccreditation] = useState("");
  const toastTimer = useRef<number | null>(null);
  const { user, loading: authLoading } = useAuth();

  const triggerToast = (msg: string, error = false) => {
    setToast({ message: msg, error });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), error ? 6000 : 3000);
  };

  const showSaveFailure = (message: string) => {
    setSaveError(message);
    triggerToast(message, true);
  };

  const handleChange = <K extends keyof BusinessProfile>(
    field: K,
    value: BusinessProfile[K]
  ) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
  };

  const finishSave = (
    result: Awaited<ReturnType<typeof saveBusinessProfile>>,
    success: string,
    onSaved?: () => void
  ) => {
    if (!result.ok) {
      showSaveFailure(result.error);
      return;
    }
    if (user && !result.cloud) {
      showSaveFailure("Sign in again, then save. These details are on this phone only until then.");
      return;
    }
    onSaved?.();
    setSaveError(null);
    triggerToast(success);
  };

  const vatParsed = parseUkVatNumber(profile.vatNumber);
  const vatNumberError = profile.vatRegistered && !vatParsed.ok ? vatParsed.error : "";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || authLoading) return;
    if (profile.vatRegistered && !vatParsed.ok) {
      showSaveFailure(vatParsed.error);
      return;
    }
    const nextProfile = {
      ...profile,
      vatNumber: vatParsed.ok ? vatParsed.vatNumber : "",
    };
    setProfile(nextProfile);
    setSaving(true);
    void saveBusinessProfile(nextProfile)
      .then((result) => {
        finishSave(result, "Business profile & branding saved successfully!", () => {
          const filled = fillInvoicePaymentDetails();
          if (filled > 0) {
            window.setTimeout(
              () => triggerToast(`Payment details added to ${filled} unpaid invoice${filled === 1 ? "" : "s"}.`),
              3000
            );
          }
        });
      })
      .finally(() => setSaving(false));
  };

  const handleReset = () => {
    if (saving || authLoading) return;
    if (
      !confirm(
        "Clear your business details?\n\nThis removes your business name, contact details, logo, VAT and bank details, accreditations, and terms. Your quotes, invoices, customers, and rates stay."
      )
    ) {
      return;
    }
    setSaving(true);
    void saveBusinessProfile(DEFAULT_BUSINESS_PROFILE)
      .then((result) => {
        finishSave(
          result,
          "Business details cleared. Add your business name before you send a quote.",
          () => setProfile(DEFAULT_BUSINESS_PROFILE)
        );
      })
      .finally(() => setSaving(false));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      triggerToast("Logo image size should be under 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const base64 = uploadEvent.target?.result as string;
      if (base64) {
        handleChange("logoUrl", base64);
        triggerToast("Logo uploaded. Click 'Save Changes' to apply.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    handleChange("logoUrl", "");
    triggerToast("Logo removed.");
  };

  const handleAddAccreditation = () => {
    const val = newAccreditation.trim();
    if (!val) return;
    if (profile.accreditations.includes(val)) {
      triggerToast("This accreditation is already added.");
      return;
    }
    handleChange("accreditations", [...profile.accreditations, val]);
    setNewAccreditation("");
  };

  const handleRemoveAccreditation = (index: number) => {
    handleChange(
      "accreditations",
      profile.accreditations.filter((_, i) => i !== index)
    );
  };

  const trades = [
    "General Building & Renovation",
    "Plumbing & Heating",
    "Electrical Contractor",
    "Carpentry & Joinery",
    "Roofing & Cladding",
    "Painting & Decorating",
    "Landscaping & Groundworks",
    "Plastering & Rendering",
    "Bricklaying & Masonry",
    "HVAC & Air Conditioning",
  ];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 min-w-0">
      {/* Toast Alert */}
      {toast && (
        <div
          role={toast.error ? "alert" : "status"}
          className="fixed top-20 right-4 z-50 max-w-sm bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-start gap-2.5 text-sm font-semibold border border-slate-700 animate-in slide-in-from-top-2"
        >
          {toast.error ? (
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-300" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight flex items-start gap-2.5 min-w-0 break-words">
            <Building2 className="w-8 h-8 text-clay-700 shrink-0" />
            <span>Business profile</span>
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Configure your trade business details, bank details for deposits, and real accreditations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-11 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear business details</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-8 space-y-8">
        {/* Section 1: Business Identity */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <Building2 className="w-5 h-5 text-clay-700" />
            <h2 className="font-bold text-lg text-slate-900">Business Identity</h2>
          </div>

          {/* Logo Upload Card */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="w-20 h-20 rounded-2xl bg-white border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0 shadow-xs relative">
              {profile.logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={profile.logoUrl}
                  alt={profile.companyName || "Your logo"}
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <div className="text-center p-2">
                  <Building2 className="w-6 h-6 text-slate-300 mx-auto" />
                  <span className="text-[9px] text-slate-400 font-bold block mt-1">NO LOGO</span>
                </div>
              )}
            </div>

            <div className="space-y-1 text-center sm:text-left flex-1">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                Trade Company Logo
              </span>
              <p className="text-xs text-slate-500">
                Upload your company branding (PNG, JPG, SVG). This logo will appear at the top of all PDF quotes and invoices.
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-clay-700 hover:bg-clay-800 text-white shadow-xs transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{profile.logoUrl ? "Change Logo" : "Upload Logo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {profile.logoUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Company / Trading Name *
              </label>
              <input
                type="text"
                required
                value={profile.companyName}
                onChange={(e) => handleChange("companyName", e.target.value)}
                placeholder="e.g. Apex Building Solutions Ltd"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Your name (optional)
              </label>
              <input
                type="text"
                value={profile.ownerName}
                onChange={(e) => handleChange("ownerName", e.target.value)}
                placeholder="e.g. Mark Robinson"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Primary Trade Specialty
              </label>
              <select
                value={profile.trade}
                onChange={(e) => handleChange("trade", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium bg-white"
              >
                {trades.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Trading As / Subtitle (Optional)
              </label>
              <input
                type="text"
                value={profile.tradingName || ""}
                onChange={(e) => handleChange("tradingName", e.target.value)}
                placeholder="e.g. Residential & Commercial Contractors"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Business address (optional)
              </label>
              <input
                type="text"
                value={profile.address}
                onChange={(e) => handleChange("address", e.target.value)}
                placeholder="e.g. Unit 3, Oakwood Trade Centre, Bristol, BS8 1AB"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Contact Information */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <Phone className="w-5 h-5 text-clay-700" />
            <h2 className="font-bold text-lg text-slate-900">Contact Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Phone number (optional)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={profile.phone}
                  onChange={(e) => handleChange("phone", e.target.value)}
                  placeholder="+44 7700 900000"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Email address (optional)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  placeholder="quotes@company.co.uk"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
                />
              </div>
              <EmailTypoHint email={profile.email} onFix={(fixed) => handleChange("email", fixed)} />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Website (Optional)
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={profile.website || ""}
                  onChange={(e) => handleChange("website", e.target.value)}
                  placeholder="www.company.co.uk"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="review-url"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Review link (optional)
              </label>
              <div className="relative">
                <Star className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
                <input
                  id="review-url"
                  type="url"
                  inputMode="url"
                  value={profile.googleReviewUrl || ""}
                  onChange={(e) => handleChange("googleReviewUrl", e.target.value)}
                  placeholder="https://g.page/r/your-business/review"
                  aria-describedby="review-url-help"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
                />
              </div>
              <p id="review-url-help" className="mt-1.5 text-xs text-slate-500">
                Your Google, Checkatrade, or Trustpilot review page. After a job is paid you can send it to the customer
                in one tap. In Google Business Profile, tap &ldquo;Ask for reviews&rdquo; to copy your link.
              </p>
              {profile.googleReviewUrl && !cleanReviewUrl(profile.googleReviewUrl) && (
                <p className="mt-1.5 text-sm font-semibold text-red-700">That doesn&apos;t look like a web link. Copy the full link and paste it here.</p>
              )}
            </div>
          </div>
        </div>

        {/* VAT. Off unless the tradesperson is registered. */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="font-bold text-lg text-slate-900">VAT</h2>
            <p className="text-xs text-slate-500 mt-1">
              Off unless you are registered for VAT. Prices you type, and AI prices, are excluding VAT. When this is on, 20% is added on the quote and the invoice.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="VAT registered">
            <button
              type="button"
              aria-pressed={!profile.vatRegistered}
              onClick={() => handleChange("vatRegistered", false)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${
                !profile.vatRegistered
                  ? "border-clay-700 bg-clay-50 text-ink"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              No, not registered
            </button>
            <button
              type="button"
              aria-pressed={profile.vatRegistered}
              onClick={() => handleChange("vatRegistered", true)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${
                profile.vatRegistered
                  ? "border-clay-700 bg-clay-50 text-ink"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              Yes, VAT registered
            </button>
          </div>
          {profile.vatRegistered && (
            <div>
              <label htmlFor="vatNumber" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                VAT number (optional)
              </label>
              <input
                id="vatNumber"
                type="text"
                inputMode="text"
                autoComplete="off"
                value={profile.vatNumber || ""}
                onChange={(e) => handleChange("vatNumber", e.target.value)}
                placeholder="GB123456789"
                aria-invalid={Boolean(vatNumberError)}
                aria-describedby={vatNumberError ? "vat-number-error" : "vat-number-hint"}
                className={`w-full min-h-11 px-3.5 py-2.5 rounded-xl border text-sm font-mono font-medium focus:outline-none focus:ring-2 focus:ring-clay-600 ${
                  vatNumberError ? "border-rose-400" : "border-slate-300"
                }`}
              />
              {vatNumberError ? (
                <p id="vat-number-error" role="alert" className="mt-1.5 text-xs font-semibold text-rose-700">
                  {vatNumberError}
                </p>
              ) : (
                <p id="vat-number-hint" className="mt-1.5 text-xs text-slate-500">
                  9 digits, with or without GB. Shown on the quote as VAT reg no when you fill it in.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Section 3: Bank Details & Invoicing */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <CreditCard className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="font-bold text-lg text-slate-900">Bank Details for Deposits & Payments</h2>
              <p className="text-xs text-slate-500">
                Shown to clients upon digital quote acceptance for wire transfers & deposits.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Bank Name
              </label>
              <input
                type="text"
                value={profile.bankName || ""}
                onChange={(e) => handleChange("bankName", e.target.value)}
                placeholder="e.g. Barclays Bank"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Sort Code
              </label>
              <input
                type="text"
                value={profile.bankSortCode || ""}
                onChange={(e) => handleChange("bankSortCode", e.target.value)}
                placeholder="20-00-00"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Account Number
              </label>
              <input
                type="text"
                value={profile.bankAccountNumber || ""}
                onChange={(e) => handleChange("bankAccountNumber", e.target.value)}
                placeholder="12345678"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono font-medium"
              />
            </div>
          </div>

        </div>

        {/* Section 4: Verified Accreditations */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="font-bold text-lg text-slate-900">Trade Accreditations & Licenses</h2>
              <p className="text-xs text-slate-500">
                Only list registrations your business legitimately holds. These display on customer quotes.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Legal notice:</strong> Only type registrations you actually hold, such as Gas Safe or NICEIC. This app will not add them for you.
            </span>
          </div>

          {/* Current Accreditations */}
          <div className="space-y-2">
            {profile.accreditations.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2">
                No accreditations registered. Add your active trade memberships below.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {profile.accreditations.map((acc, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{acc}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveAccreditation(idx)}
                      className="text-indigo-500 hover:text-rose-600 ml-1 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Add Accreditation Input */}
          <div className="flex gap-2 min-w-0">
            <input
              type="text"
              value={newAccreditation}
              onChange={(e) => setNewAccreditation(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddAccreditation();
                }
              }}
              placeholder="Type a registration you hold, including the real number"
              className="min-w-0 flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
            />
            <button
              type="button"
              onClick={handleAddAccreditation}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Section 5: Quote Terms & Defaults */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <FileText className="w-5 h-5 text-clay-700" />
            <h2 className="font-bold text-lg text-slate-900">Default Quote Terms & Conditions</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Default Deposit %
              </label>
              <div className="relative">
                <NumberField
                  decimal={false}
                  min={0}
                  max={100}
                  value={profile.defaultDepositPercent}
                  onValue={(next) => handleChange("defaultDepositPercent", next ?? 0)}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 pr-10 text-base font-medium focus:outline-none focus:ring-2 focus:ring-clay-600"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="default-deposit-covers" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Deposit covers
              </label>
              <input
                id="default-deposit-covers"
                value={profile.defaultDepositCovers || ""}
                maxLength={160}
                onChange={(event) => handleChange("defaultDepositCovers", event.target.value.slice(0, 160))}
                placeholder="Materials and first-week labour"
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base font-medium focus:outline-none focus:ring-2 focus:ring-clay-600"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Optional. New quotes start with this. Leave it blank if you do not want it on the quote.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Payment Terms (Days)
              </label>
              <NumberField
                decimal={false}
                min={0}
                value={profile.paymentTermsDays}
                onValue={(next) => handleChange("paymentTermsDays", next ?? 0)}
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base font-medium focus:outline-none focus:ring-2 focus:ring-clay-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Quote Validity (Days)
              </label>
              <NumberField
                decimal={false}
                min={1}
                max={365}
                value={profile.quoteValidityDays}
                onValue={(next) => handleChange("quoteValidityDays", next ?? 1)}
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 text-base font-medium focus:outline-none focus:ring-2 focus:ring-clay-600"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Used for new quotes. Quotes already sent keep the days they were sent with.
              </p>
            </div>

            <div className="sm:col-span-3 rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-2">
              <h3 className="text-sm font-black text-slate-900">14-day cancellation</h3>
              <p className="text-sm font-semibold text-slate-800">{CANCELLATION_STATEMENT}</p>
              <p className="text-sm text-slate-700">{EARLY_START_LABEL}</p>
              <p className="text-sm text-slate-700">{CANCELLATION_TERMS}</p>
              <p className="text-xs text-slate-500">{CANCELLATION_NOT_ADVICE} Customers see the short note, and can tick the early-start line, when they accept. A new account starts with the same words in the terms below. You can edit those terms.</p>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Standard Terms & Conditions Note
              </label>
              <textarea
                rows={4}
                value={profile.termsAndConditions || ""}
                onChange={(e) => handleChange("termsAndConditions", e.target.value)}
                placeholder="Terms and guarantee information shown at the bottom of customer quote acceptance page."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-clay-600 text-sm font-medium"
              />
            </div>
          </div>
        </div>

        {/* Section 6: Quote DNA & Personal Pricing Memory */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border-2 border-indigo-100 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-black text-lg text-slate-900">Quote DNA & Pricing Memory</h2>
                <p className="text-xs text-slate-500">
                  Saved quotes can update your usual hourly rate. Check the figures before you rely on them.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
              Auto-Adapting
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="day-rate" className="mb-1 block text-sm font-bold text-slate-900">
                Day rate (£)
              </label>
              <p className="mb-1.5 text-xs text-slate-500">
                What you charge for a day on site. Not sure?{" "}
                <Link href="/day-rate-calculator" className="font-semibold text-clay-700 underline">
                  Use the free day rate calculator
                </Link>
              </p>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">£</span>
                <NumberField
                  id="day-rate"
                  min={50}
                  value={pricingMemory.laborDayRate}
                  aria-label="Day rate in pounds"
                  onValue={(next) => {
                    const laborDayRate = next ?? 0;
                    setPricingMemory((prev) => {
                      const updated = { ...prev, laborDayRate, ratesSetByHand: true };
                      savePricingMemory(updated);
                      return updated;
                    });
                  }}
                  className="min-h-12 w-full rounded-xl border border-slate-300 pl-8 pr-3.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="call-out-fee" className="mb-1 block text-sm font-bold text-slate-900">
                Call-out fee (£)
              </label>
              <p className="mb-1.5 text-xs text-slate-500">
                Optional. Leave this at 0 if you do not charge one. It is added to a quote only when you tap Add call-out fee.
              </p>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">£</span>
                <NumberField
                  id="call-out-fee"
                  min={0}
                  value={pricingMemory.callOutFee ?? 0}
                  aria-label="Call-out fee in pounds"
                  onValue={(next) => {
                    const callOutFee = roundMoney(Math.max(0, next ?? 0));
                    setPricingMemory((prev) => {
                      const updated = { ...prev, callOutFee };
                      savePricingMemory(updated);
                      return updated;
                    });
                  }}
                  className="min-h-12 w-full rounded-xl border border-slate-300 pl-8 pr-3.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="hourly-rate" className="mb-1.5 block text-sm font-bold text-slate-900">
                Hourly rate (£)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">£</span>
                <NumberField
                  id="hourly-rate"
                  min={10}
                  value={pricingMemory.laborHourlyRate}
                  aria-label="Hourly rate in pounds"
                  onValue={(next) => {
                    const laborHourlyRate = next ?? 0;
                    setPricingMemory((prev) => {
                      const updated = { ...prev, laborHourlyRate, ratesSetByHand: true };
                      savePricingMemory(updated);
                      return updated;
                    });
                  }}
                  className="min-h-12 w-full rounded-xl border border-slate-300 pl-8 pr-3.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="material-markup" className="mb-1.5 block text-sm font-bold text-slate-900">
                Material markup (%)
              </label>
              <div className="relative">
                <NumberField
                  id="material-markup"
                  decimal={false}
                  min={0}
                  max={100}
                  value={pricingMemory.preferredMarkupPercent}
                  aria-label="Material markup percent"
                  onValue={(next) => {
                    const preferredMarkupPercent = next ?? 0;
                    setPricingMemory((prev) => {
                      const updated = { ...prev, preferredMarkupPercent };
                      savePricingMemory(updated);
                      return updated;
                    });
                  }}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 pr-10 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
              </div>
            </div>
          </div>

          <Link
            href="/settings/prices"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-700 px-4 text-base font-bold text-white"
          >
            My price list
          </Link>
          <p className="text-sm leading-relaxed text-slate-600">
            Add the materials and jobs you price often. Build the quote uses a matching price, and on a quote you can tap Add from my price list. You still check every line.
          </p>

          <div className="p-3.5 bg-indigo-50/70 border border-indigo-200/60 rounded-xl flex items-center justify-between text-xs text-indigo-900">
            <span>
              <strong>Your usual rates:</strong> New quotes use your £{pricingMemory.laborDayRate}/day rate, £{pricingMemory.laborHourlyRate}/hr rate, and {pricingMemory.preferredMarkupPercent}% markup.
              {pricingMemory.callOutFee ? ` Call-out fee £${pricingMemory.callOutFee}. Add it on a quote when you want it.` : ""}
            </span>
            {pricingMemory.totalQuotesLearned ? (
              <span className="text-[11px] font-bold text-indigo-700 shrink-0">
                Learned from {pricingMemory.totalQuotesLearned} quote{pricingMemory.totalQuotesLearned > 1 ? "s" : ""}
              </span>
            ) : null}
          </div>
        </div>

        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <h2 className="font-bold text-lg text-ink">Pricing</h2>
          <p className="text-sm text-stone-600">
            {brand.foundingDetail} Card payments are switched off on this site today. Photos you add to a quote are stored with that quote once you are signed in.
          </p>
          <Link href="/pricing" className="inline-flex text-sm font-semibold text-clay-800 underline">
            What is included
          </Link>
        </div>

        {saveError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{saveError}</span>
          </div>
        ) : null}

        {/* Action Save Button */}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={saving || authLoading}
            className="inline-flex min-h-12 items-center gap-2 bg-clay-700 hover:bg-clay-800 disabled:opacity-60 text-white font-bold py-3.5 px-8 rounded-xl shadow-md transition active:scale-[0.98]"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Saving..." : "Save Business Profile"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
