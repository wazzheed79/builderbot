/**
 * The only place the product name, tagline, and owner contact are defined.
 * To rename the product, change `name`, `shortName`, and `tagline` here.
 * Owner name and email are `ownerName` and `ownerEmail`.
 * Screens, page titles, the PWA manifest, and AI prompts read these fields.
 *
 * Do not put a website domain in this file. The live address can change.
 * Use relative links such as /quotes. When an absolute link is required
 * (a printed flyer or a share message), use the address of the site that
 * is actually open, or NEXT_PUBLIC_APP_URL if the owner has set it.
 */
/** One price sentence. Home, pricing, terms, and the footer all use this. */
export const FIRST_HUNDRED_OFFER =
  "The first 100 users get 12 months free, even after beta ends. After that it's £9.99/month or £99/year.";

export const brand = {
  name: "Chuffed Quotes",
  shortName: "Chuffed",
  tagline: "Quotes in under 2 minutes",
  description: `Turn rough job notes into a professional itemised quote in minutes. Send a link or WhatsApp. Customers accept with no login. ${FIRST_HUNDRED_OFFER}`,
  foundingTitle: "Founding member offer",
  foundingDetail: FIRST_HUNDRED_OFFER,
  ownerName: "Michael Boylen",
  ownerEmail: "hello@chuffedquotes.co.uk",
  ownerRole: "a sole trader in the United Kingdom",
};

/**
 * Optional absolute site address from the host environment.
 * Empty when it has not been set. Callers should fall back to a relative link
 * or the browser's current address.
 * @returns {string}
 */
export function configuredSiteUrl() {
  const raw =
    typeof process !== "undefined" && process.env && process.env.NEXT_PUBLIC_APP_URL
      ? process.env.NEXT_PUBLIC_APP_URL
      : "";
  return String(raw).trim().replace(/\/$/, "");
}
