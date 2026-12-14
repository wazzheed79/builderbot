import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand.mjs";
import { absoluteCanonicalUrl } from "@/lib/site-urls.mjs";
import FoundingOffer from "@/components/FoundingOffer";

const pricingUrl = absoluteCanonicalUrl("/pricing");
const pricingDescription = `${brand.foundingDetail} Build professional quotes in under 2 minutes.`;

export const metadata: Metadata = {
  title: "Pricing",
  description: pricingDescription,
  alternates: { canonical: pricingUrl },
  openGraph: {
    title: `Pricing · ${brand.name}`,
    description: pricingDescription,
    url: pricingUrl,
  },
};

export default function PricingPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <FoundingOffer />
      <h1 className="mt-4 text-3xl sm:text-4xl font-black tracking-tight text-ink">
        Pricing
      </h1>
      <p className="mt-3 text-base text-stone-600 leading-relaxed">
        Build professional quotes in under 2 minutes. Card payments are not taken on this site today.
      </p>

      <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-black text-ink">What you can do now</h2>
        <ul className="mt-4 space-y-2 text-sm text-stone-700">
          <li>Write a quote on your phone, with prices you can edit.</li>
          <li>Save customers in this browser, or sign in so they sync to your account.</li>
          <li>Send a customer a link. They can read it and accept it by typing their name, if the quote was sent and has not expired.</li>
          <li>Keep your own bank details hidden until the customer has accepted.</li>
        </ul>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/try"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-clay-700 px-5 font-bold text-white hover:bg-clay-800"
          >
            Try free, sign up to send
          </Link>
          <Link
            href="/quotes"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-stone-300 bg-white px-5 font-bold text-ink hover:bg-paper"
          >
            Create a quote
          </Link>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-paper p-6">
        <h2 className="text-lg font-bold text-ink">Paying on this site</h2>
        <p className="mt-2 text-sm text-stone-600">
          {brand.foundingDetail} No VAT charged: Chuffed Quotes is not VAT registered. Card payments are switched off, so nobody is charged from this page.
        </p>
        <button
          type="button"
          disabled
          className="mt-4 inline-flex min-h-12 cursor-not-allowed items-center justify-center rounded-xl bg-stone-200 px-5 font-bold text-stone-500"
        >
          Coming soon
        </button>
      </div>
    </div>
  );
}
