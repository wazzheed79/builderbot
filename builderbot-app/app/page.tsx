import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { brand, configuredSiteUrl } from "@/lib/brand.mjs";
import { OWN_PRICES_LINE } from "@/lib/price-memory.mjs";
import HomeCtas from "@/components/HomeCtas";
import HomeVoice from "@/components/HomeVoice";
import VanWalkthroughModal from "@/components/VanWalkthroughModal";
import {
  Wrench,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Smartphone,
  ShieldCheck,
  Mic,
  MessageCircle,
  ListChecks,
  Layers,
  Calculator,
} from "lucide-react";

/** Chuffed Quotes is not VAT registered. Change this line if that changes. Empty hides it. */
const PRICING_VAT_LINE = "No VAT charged. Chuffed Quotes is not VAT registered.";

/** Real screenshots of the app with sample data (390 x 844 phone, saved at 2x). Retake when those screens change. */
const APP_SCREENS = [
  {
    src: "/screens/builder-job.webp",
    caption: "Type or talk the job. Build the quote, then check the prices.",
    alt: "The quote builder on a phone: rough notes for an en-suite refit, a Build the quote button, and a £1,665 total.",
  },
  {
    src: "/screens/customer-quote.webp",
    caption: "Your customer opens the link. No app or login.",
    alt: "The customer's quote on a phone: Premier Trade Services, En-suite Bathroom Renovation, from £1,665, with an Accept button.",
  },
  {
    src: "/screens/customer-choose.webp",
    caption: "They pick Standard, Better, or Premium and accept.",
    alt: "The customer choosing a price: Standard £1,665, Better £1,914.75, Premium £2,164.50, each with what it includes.",
  },
];

const PRICING_INCLUDES = [
  "Quotes from your notes or your voice, itemised for you",
  "Standard, Better, and Premium options your customer picks from",
  "Send on WhatsApp, by text, or by email",
  "Your customer accepts by typing their name, with no app or login",
  "Invoices, a customer list, and your own price list",
  "The day rate calculator",
];

/** The founder card picture. Put a square photo in /public and set brand.founderPhoto to its path. */
function FounderAvatar() {
  const photo = (brand as { founderPhoto?: string }).founderPhoto;
  const initials = brand.ownerName
    .split(/\s+/)
    .map((part: string) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt={brand.ownerName}
        width={64}
        height={64}
        className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-clay-200 ring-offset-2 ring-offset-white"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-clay-600 to-clay-800 text-xl font-black tracking-wide text-white ring-2 ring-clay-200 ring-offset-2 ring-offset-white"
    >
      {initials}
    </div>
  );
}

const site = configuredSiteUrl() || "https://www.chuffedquotes.co.uk";

export const metadata: Metadata = {
  title: {
    absolute: `${brand.name} — rough notes into a professional quote`,
  },
  description: brand.description,
  alternates: { canonical: "/" },
  openGraph: {
    title: `${brand.name} — rough notes into a professional quote`,
    description: brand.description,
    url: "/",
  },
};

const steps = [
  {
    title: "Say the job",
    body: "Talk for a moment in the van, or type a few rough notes. Plain English is enough.",
  },
  {
    title: "Check the prices",
    body: "You get an itemised list. Your saved day rate and prices are used when you have set them. Change any line. Send one price, or Standard, Better, and Premium.",
  },
  {
    title: "Send the link",
    body: "Share it by link or WhatsApp. Your customer picks a price if you offered a choice, then accepts. No login for them.",
  },
];

const features = [
  {
    icon: Mic,
    title: "Talk or type",
    body: "Describe the job out loud, or type it. You read the result before anyone else does.",
  },
  {
    icon: ListChecks,
    title: "Your prices",
    body: `${OWN_PRICES_LINE} You still check every line. A rough estimate is labelled as one.`,
  },
  {
    icon: MessageCircle,
    title: "Link or WhatsApp",
    body: "Sign in, save the quote, then send the customer link. They open it on their phone.",
  },
  {
    icon: Layers,
    title: "One price, or three",
    body: "Offer a single total, or Standard, Better, and Premium. Each price says what is included, or what changes from the one below. The customer picks one.",
  },
  {
    icon: ShieldCheck,
    title: "Your name on it",
    body: "The quote uses the business name, logo, and terms you save in settings.",
  },
  {
    icon: Smartphone,
    title: "Built for a phone",
    body: "Large buttons, so you can put a quote together from the driver's seat.",
  },
];

const faqs = [
  {
    q: "Can I try it without signing up?",
    a: "Yes. Tap Try free, sign up to send. Type a job, or use a decorating, plumbing, or electrics example. You see Standard, Better, and Premium, and a preview of the customer page under the name Your Business Name. It is not saved, and you cannot send it, until you create an account.",
  },
  {
    q: "What does Chuffed Quotes do?",
    a: "It turns rough notes about a job into an itemised quote you can edit, then a link your customer can open.",
  },
  {
    q: "Does my customer need an account?",
    a: "No. They open the link, read the quote, pick a price if you offered more than one, and can accept or decline. They do not sign in.",
  },
  {
    q: "Can I send it on WhatsApp?",
    a: "Yes, after you sign in and save the quote. A customer link is only offered once the quote is saved online. Until then it stays in this browser.",
  },
  {
    q: "What are Standard, Better, and Premium?",
    a: "An optional set of three prices on one quote. Standard says what is included. Better and Premium say what changes from the price below, in short plain points. You check each one before you send it. The customer chooses one. You can also send a single price.",
  },
  {
    q: "Do I have to keep the suggested prices?",
    a: "No. Change any line before the customer sees it. If a build is only a rough estimate, the quote says so.",
  },
  {
    q: "Will it use my prices?",
    a: `${OWN_PRICES_LINE} Save them in Settings after you sign in. You still check every line before you send it. The try-it page does not save a price list.`,
  },
  {
    q: "Is it free?",
    a: brand.foundingDetail,
  },
  {
    q: "Can it be printed?",
    a: "Yes. The customer page has Print / Save PDF. The printout shows your business name, the lines, the total, and VAT when you turned VAT on. Bank details are shown after they accept, and only if you saved them.",
  },
];

const previewLines = [
  {
    description: "Thermostatic Bar Shower Kit & Riser Rail",
    qty: "1",
    rate: "£245.00",
    total: "£245.00",
  },
  {
    description: "Chrome Heated Towel Rail (1200x500mm) + Valves",
    qty: "1",
    rate: "£165.00",
    total: "£165.00",
  },
  {
    description: "Plumbing labour and a system power flush",
    qty: "8 hrs",
    rate: "£55.00",
    total: "£440.00",
  },
];

const trades = [
  "Builders",
  "Plumbers",
  "Electricians",
  "Carpenters",
  "Roofers",
  "Painters & Decorators",
  "Landscapers",
];

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: brand.name,
    url: site,
    description: brand.description,
    inLanguage: "en-GB",
    publisher: {
      "@type": "Person",
      name: brand.ownerName,
      email: brand.ownerEmail,
    },
  };

  return (
    <div className="flex min-h-screen flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="bg-gradient-to-b from-paper via-white to-paper px-4 pb-10 pt-4 sm:px-6 sm:pb-16 sm:pt-8 lg:px-8 lg:pb-20 lg:pt-14">
        <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14">
          <div className="min-w-0">
            <p className="rounded-2xl border border-clay-200 bg-clay-50 px-3.5 py-2 text-sm font-semibold leading-snug text-clay-900 shadow-2xs">
              {brand.foundingDetail}
            </p>
            <h1 className="mt-3 text-[1.65rem] font-black leading-[1.15] tracking-tight text-ink sm:mt-4 sm:text-5xl sm:leading-[1.12]">
              Quote from the van in a couple of minutes. <span className="text-clay-700">Never lose another Sunday to paperwork.</span>
            </h1>
            <p className="mt-3 text-base leading-snug text-stone-700 sm:mt-4 sm:text-lg sm:leading-relaxed">
              Speak or type rough notes on site. Check the prices, then send the quote on WhatsApp.
              Your customer picks Standard, Better, or Premium and types their name to accept.
            </p>
            <HomeCtas className="mt-3 sm:mt-6" />
            <div className="mt-3 sm:mt-4">
              <VanWalkthroughModal />
            </div>
            <ul className="mt-5 flex flex-col gap-2 text-sm font-medium text-stone-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                Try a quote with no account
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{OWN_PRICES_LINE}</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                You check and adjust every price before sending
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                Your customer types their name to accept (no app or login for them)
              </li>
            </ul>
            <HomeVoice />
          </div>

          <figure className="min-w-0" aria-label="Example quote. Not a real customer or business.">
            <figcaption className="mb-3 text-center text-xs font-bold uppercase tracking-wider text-stone-600 lg:text-left">
              Example of the quote your customer sees
            </figcaption>
            {/* On a phone the page is already a phone, so the device frame starts at sm. */}
            <div className="sm:mx-auto sm:max-w-[420px] sm:rounded-[2.75rem] sm:bg-ink sm:p-3 sm:shadow-2xl sm:shadow-ink/30">
            <div className="mx-auto mb-2 hidden h-1.5 w-20 rounded-full bg-white/25 sm:block" aria-hidden="true" />
            <div className="quote-document @container relative overflow-hidden rounded-2xl border border-stone-200 bg-[#fffdf8] shadow-xl sm:rounded-[2rem] sm:border-0 sm:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-paper px-4 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-clay-700 text-white">
                    <Wrench className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-clay-800">Example</p>
                    <h2 className="truncate text-base font-bold text-ink">Premier Trade Services</h2>
                    <p className="text-xs text-stone-600">Sample quote #BB-1042. Not a real business.</p>
                  </div>
                </div>
                <span className="rounded-full border border-clay-200 bg-white px-2.5 py-1 text-xs font-semibold text-clay-800">
                  Ready to check
                </span>
              </div>

              <div className="relative space-y-6 p-4 sm:p-8">
                <div className="demo-notes pointer-events-none absolute inset-0 z-10 flex flex-col justify-center gap-3 bg-[#fffdf8] p-5 sm:p-8">
                  <p className="text-xs font-bold uppercase tracking-wider text-clay-800">Spoken in the van</p>
                  <p className="demo-line text-base font-medium text-ink">En-suite shower needs replacing.</p>
                  <p className="demo-line text-base font-medium text-ink">New thermostatic bar shower and a heated towel rail.</p>
                  <p className="demo-line text-base font-medium text-ink">About a day on site.</p>
                </div>
                <div className="grid grid-cols-1 gap-4 border-b border-slate-100 pb-6 text-sm sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-500">Client</span>
                    <p className="mt-0.5 font-semibold text-ink">Sarah Jenkins</p>
                    <p className="text-xs text-stone-600">24 Orchard Way, Bristol</p>
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-500">Job</span>
                    <p className="mt-0.5 font-semibold text-ink">En-suite Shower & Radiator Replacement</p>
                    <p className="text-xs text-stone-600">Full thermostatic valve fitment, tiling prep & testing</p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 text-sm">
                  {previewLines.map((line) => (
                    <div
                      key={line.description}
                      className="grid gap-3 py-3 @lg:grid-cols-[minmax(0,1fr)_18rem] @lg:items-end @lg:gap-8"
                    >
                      <p className="font-medium leading-snug text-ink">{line.description}</p>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Qty</p>
                          <p className="mt-0.5 whitespace-nowrap tabular-nums text-stone-700">{line.qty}</p>
                        </div>
                        <div className="min-w-0 border-l border-slate-200 pl-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Rate</p>
                          <p className="mt-0.5 whitespace-nowrap tabular-nums text-stone-700">{line.rate}</p>
                        </div>
                        <div className="min-w-0 border-l border-slate-200 pl-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Total</p>
                          <p className="mt-0.5 whitespace-nowrap font-semibold tabular-nums text-ink">{line.total}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-4 sm:flex-row sm:items-end">
                  <div className="space-y-1 text-xs text-stone-700">
                    <p>Subtotal (ex VAT) £850.00</p>
                    <p>VAT (20%) £170.00</p>
                    <p className="font-semibold text-ink">Pay £204.00 to book (20% of total incl. VAT)</p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-xs font-semibold uppercase text-stone-500">Total inc VAT</span>
                    <p className="text-3xl font-black tabular-nums text-ink">£1,020.00</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                    </span>
                    <span className="font-semibold">Ready to send on WhatsApp</span>
                  </div>
                  <span className="shrink-0 rounded bg-emerald-100/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">They type their name</span>
                </div>

                <p className="text-xs leading-relaxed text-stone-600">
                  This sample is one price. On a real quote you can also offer Standard, Better, and Premium,
                  and the customer picks one. Sarah Jenkins and Premier Trade Services are not real.
                </p>
              </div>
            </div>
            </div>
          </figure>
        </div>

        <div className="mx-auto mt-10 max-w-6xl border-t border-stone-200 pt-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Made for</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {trades.map((trade) => (
              <li
                key={trade}
                className="rounded-lg border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-700"
              >
                {trade}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        className="border-t border-stone-200 bg-paper py-12 sm:py-16"
        aria-labelledby="screens-heading"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 id="screens-heading" className="text-3xl font-black tracking-tight text-ink">
            What it looks like on a phone
          </h2>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-stone-700">
            Screenshots of the real app. The business, customer, and prices are a sample.
          </p>
        </div>
        <ol className="mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 sm:px-6 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-3 lg:gap-8 lg:overflow-visible lg:px-8">
          {APP_SCREENS.map((screen, index) => (
            <li key={screen.src} className="w-[72vw] max-w-[280px] shrink-0 snap-center lg:w-auto lg:max-w-none">
              <div className="mx-auto max-w-[300px] rounded-[2.25rem] bg-ink p-2.5 shadow-xl shadow-ink/25">
                <Image
                  src={screen.src}
                  alt={screen.alt}
                  width={390}
                  height={844}
                  sizes="(min-width: 1024px) 300px, 72vw"
                  className="h-auto w-full rounded-[1.75rem]"
                />
              </div>
              <p className="mx-auto mt-4 max-w-[300px] text-sm font-bold text-ink">
                <span className="mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-clay-700 text-xs text-white">
                  {index + 1}
                </span>
                {screen.caption}
              </p>
            </li>
          ))}
        </ol>
        <p className="mx-auto mt-2 max-w-6xl px-4 text-xs text-stone-600 sm:px-6 lg:px-8">
          Sample quote, not a real business. Premier Trade Services and Sarah Jenkins are not real.
        </p>
      </section>

      <section className="border-t border-stone-200 bg-white px-4 py-12 sm:px-6 sm:py-16 lg:px-8" aria-labelledby="how-heading">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 id="how-heading" className="text-3xl font-black tracking-tight text-ink">
                How it works
              </h2>
              <p className="mt-2 max-w-2xl text-base text-stone-700">
                Three steps, from notes on site to a quote the customer can accept.
              </p>
            </div>
            <VanWalkthroughModal variant="compact" buttonText="Quick van demo" />
          </div>
          <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="rounded-2xl border border-stone-200 bg-paper p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-clay-700 text-base font-black text-white">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-700">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-stone-200 bg-white px-4 py-12 sm:px-6 lg:px-8" aria-labelledby="day-rate-heading">
        <div className="mx-auto flex max-w-3xl flex-col gap-5 rounded-3xl border border-clay-200 bg-clay-50 p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-clay-700 text-white">
            <Calculator className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-widest text-clay-700">Free tool · no sign-up</p>
            <h2 id="day-rate-heading" className="mt-1 text-2xl font-black tracking-tight text-ink">
              What should your day rate be?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">
              Start with what you want to take home. The calculator adds tax, NI, the van and tools, and the
              days you cannot charge, then puts the rate straight into your quotes.
            </p>
          </div>
          <Link
            href="/day-rate-calculator"
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-clay-700 px-5 font-bold text-white hover:bg-clay-800"
          >
            Free day rate calculator
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="border-t border-stone-200 bg-paper px-4 py-12 sm:px-6 sm:py-16 lg:px-8" aria-labelledby="features-heading">
        <div className="mx-auto max-w-6xl">
          <h2 id="features-heading" className="text-3xl font-black tracking-tight text-ink">
            What you get
          </h2>
          <p className="mt-2 max-w-2xl text-base text-stone-700">
            A short list. Nothing here needs a card, and nothing is switched on that the app does not do.
          </p>
          <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.title} className="rounded-2xl border border-stone-200 bg-white p-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-clay-100 text-clay-800">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-ink">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-700">{feature.body}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="border-t border-stone-200 bg-white px-4 py-12 sm:px-6 sm:py-16 lg:px-8" aria-labelledby="faq-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="faq-heading" className="text-3xl font-black tracking-tight text-ink">
            Questions
          </h2>
          <div className="faq mt-6 divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
            {faqs.map((item) => (
              <details key={item.q} className="group px-4 py-1 sm:px-5">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-bold text-ink">
                  <span>{item.q}</span>
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-clay-700 transition-transform duration-200 group-open:rotate-180"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </summary>
                <p className="pb-4 text-sm leading-relaxed text-stone-700">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section
        id="pricing"
        className="scroll-mt-20 bg-ink px-4 py-12 text-paper sm:px-6 sm:py-14 lg:px-8"
        aria-labelledby="pricing-heading"
      >
        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-clay-300">Pricing</p>
            <h2 id="pricing-heading" className="mt-2 text-2xl font-black leading-tight tracking-tight sm:text-3xl">
              {brand.foundingDetail}
            </h2>
            {PRICING_VAT_LINE && <p className="mt-3 text-sm font-semibold text-paper/80">{PRICING_VAT_LINE}</p>}
            <HomeCtas tone="ink" />
            <p className="mt-3 text-sm text-paper/75">No card needed to try.</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">
            <h3 className="text-base font-bold text-paper">Included in the price</h3>
            <ul className="mt-4 space-y-3 text-sm leading-snug text-paper/90">
              {PRICING_INCLUDES.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" strokeWidth={2.5} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/pricing"
              className="mt-5 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-paper underline decoration-white/40 underline-offset-4"
            >
              Full pricing and terms
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t border-stone-200 bg-paper px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-3xl flex-col gap-4 rounded-3xl border border-stone-200 bg-white p-6 sm:flex-row sm:items-start sm:p-8">
          <FounderAvatar />
          <div>
            <h2 className="text-xl font-black text-ink">From Michael Boylen</h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">
              I built {brand.name} so a job written in rough notes can become a quote a customer can
              open and accept, without an evening spent formatting it.
            </p>
            <p className="mt-3 text-xs font-bold text-ink">
              Michael Boylen · {brand.ownerEmail}
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-stone-200 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-stone-600 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-clay-700 text-white">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-bold text-ink">{brand.name}</span>
            <span>— {brand.tagline}</span>
          </div>
          <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 font-medium" aria-label="Footer">
            <Link href="/day-rate-calculator" className="inline-flex min-h-11 items-center hover:text-clay-800">
              Day rate calculator
            </Link>
            <Link href="/walkthrough" className="inline-flex min-h-11 items-center hover:text-clay-800">
              Van demo
            </Link>
            <Link href="/pricing" className="inline-flex min-h-11 items-center hover:text-clay-800">
              Pricing
            </Link>
            <Link href="/feedback" className="inline-flex min-h-11 items-center hover:text-clay-800">
              Feedback
            </Link>
            <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-clay-800">
              Privacy
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-clay-800">
              Terms
            </Link>
          </nav>
          <p>© 2026 {brand.name}</p>
        </div>
      </footer>
    </div>
  );
}
