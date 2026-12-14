# Chuffed Quotes — Agent Instructions & Collaboration Hub

> **Note for AI Agents**: This document tracks project context, architecture, completed milestones, conventions, active roadmap, and feature ideas. When a change alters behaviour, setup, or the roadmap, update `CHANGELOG.md` and the **Progress / Changelog** section of `README.md` in the same commit and pull request. Also check off completed roadmap items here, and append new ideas to **Ideas & Future Improvements**. The rule is repeated in `GEMINI.md` and `.agents/rules/keep-docs-updated.md` so Google Antigravity sees it. Do not add a hook or Action that commits those files to `main` by itself, and do not add new secrets to do it.

---

## 📌 Project Overview
- **Name:** Chuffed Quotes (short form Chuffed). Change it only in `builderbot-app/lib/brand.mjs`. The GitHub repo folder is still called builderbot.
- **Mission:** Create and send a professional, itemized quote in under two minutes for tradespeople (builders, plumbers, electricians, roofers, landscapers).
- **The main idea:** A tradesperson talks or types the job in plain English. AI drafts an itemised quote. They check the prices, send a link, and the customer signs on their phone. Card deposits are switched off during the beta.
- **Primary Repository:** `https://github.com/wazzheed79/builderbot.git`
- **Application Directory:** `builderbot-app/`

---

## 🛠 Tech Stack & Architecture
- **Framework:** Next.js 16 (App Router, React 19)
- **Language:** TypeScript (`strict: true`)
- **Styling:** Tailwind CSS (mobile-first, clean, high-contrast for on-site tradespeople)
- **Icons:** `lucide-react`
- **Speech / Audio:** Web Speech API / Voice Dictation for Van Use
- **State & Data Store:** `lib/storage.ts` (Client repository for Customers, Quotes, and Dashboard KPIs)
- **Backend / Database:** Supabase (Auth, Postgres, Storage)
- **AI Engine:** Google Gemini (structured JSON quotes). The model id lives in `builderbot-app/lib/gemini.mjs`, defaults to `gemini-3.6-flash`, and can be overridden with `GEMINI_MODEL`.
- **Payments:** Stripe code is present. Card payments and deposits are switched off in the free beta. Leave the Stripe keys blank. Invoices exist without taking a card.
- **Deployment:** Vercel. Live site: https://www.chuffedquotes.co.uk

---

## 📋 Complete Data Flow Loop
```mermaid
stateDiagram-v2
    [*] --> CustomerDirectory: Add/Manage Client Details
    CustomerDirectory --> QuoteBuilder: Select Client & Build Items
    QuoteBuilder --> MarginCalculator: Set Material Markup & Day Rates
    QuoteBuilder --> StoredQuote: Save & Issue (e.g. BB-1043)
    StoredQuote --> AcceptanceLink: Public Client URL (/q/[id])
    AcceptanceLink --> AcceptedQuote: Client Signs & Confirms
    AcceptedQuote --> DashboardKPIs: Updates Win Rate & Won Revenue Live
```

---

## 🚦 Agent Conventions & Guidelines
1. **Mobile-First Van Experience**: Tradespeople use this in their vans with work gloves or dirty hands. Large tap targets (min 44px), voice-ready, zero unnecessary forms.
2. **Review-First Verification Policy**: Do not auto-push to GitHub without explicit user review. All changes must be tested, linted, verified, and presented to the user for confirmation before committing and pushing. The owner merges to `main`. Do not add automation that commits docs or code to `main` by itself.
3. **Deterministic Prerender Compatibility**: In Next.js 16 Partial Prerendering, wrap dynamic hook consumers (`usePathname()`, `useSearchParams()`, `params`) in `<Suspense>` and avoid calling non-deterministic APIs (`Math.random()`, `new Date()`) directly in JSX during static builds.
4. **Data Sync**: When adding new fields to `Customer` or `Quote`, update `lib/storage.ts` and sync across the Customer Directory, Quote Builder, Customer Acceptance view, and Dashboard.

---

## 📝 Changelog & Completed Work

The dated record of what shipped is `CHANGELOG.md`, with a shorter copy in `README.md`. This list is the working memory for agents. Add a line here when you ship something, and add the same fact to those two files.

- [x] **Polish pass 2 (home page)**: `#pricing` section in `app/page.tsx` uses `brand.foundingDetail` unchanged plus `PRICING_VAT_LINE` (“No VAT charged. Chuffed Quotes is not VAT registered.”) and `PRICING_INCLUDES`. The offer shows in the hero pill and the pricing section only. `FounderAvatar` shows `brand.founderPhoto` when set, otherwise a round monogram. UI icons are lucide only, with no emoji in app chrome. The sample quote is a `@container` so its line rows stack inside the `sm:` phone frame. `APP_SCREENS` shows `public/screens/*.webp`, real 390x844 screenshots at 2x with sample data (Premier Trade Services, Sarah Jenkins, BB-1042). Retake them when the quote builder or customer quote changes. No database migration.
- [x] **Polish pass 1 (bugs)**: `selectTierPack` turns a plumbing, small-repair, or general pack into the new `radiator` pack when the job mentions radiators or TRVs. `chooseFallbackKind` sends radiator notes to the plumbing repair estimate before the fencing check (“panel”). Fixed foot-of-screen bars use `.page-with-bottom-bar` and `.above-tab-bar` in `app/globals.css` (padding, safe area, scroll-padding). `/try` hides its bar while the sign-up card is visible, labels a restored try-out with Clear, and shows a skeleton or a dimmed “Writing your new quote…” while busy. `/login` uses `bg-paper` and stone greys, `noValidate` forms with per-field errors, and the heading “Create your account” in sign-up mode. No database migration.
- [x] **Accepted quotes are locked, with a 14-day cancellation note**: Accepting saves a frozen snapshot (lines, prices, VAT, deposit, chosen Standard/Better/Premium option, typed name, time, and whether they asked for work to start inside 14 days). The quote is read-only after that. “Create a new version” copies it, clears the acceptance, and the customer must accept again. Both sides see “Accepted by <name> on <date>, version <N>”. The trade can open earlier versions. Older accepted quotes count as version 1. The accept step states the 14-day cancellation right in plain words, with an optional early-start tick. Settings shows the same wording and says it is not legal advice. Prices are unchanged. Migration `builderbot-app/supabase/migrations/20261214120000_quote_acceptance_versions.sql` (file only; apply in the Supabase SQL editor after Michael says yes). Until it runs, the lock holds on this phone and a new version cannot overwrite the online quote.
- [x] **Deposit, VAT, try-it, and price wording**: The customer quote, printout, and accept box say “Pay £204.00 to book (20% of total incl. VAT)”, or “(20% of total)” when no VAT is charged. The editor label is “To book the job” and says that percent is of the total, not the VAT rate. When no VAT is charged, customer pages show one total and “No VAT charged (not VAT registered)”, and they do not say “excluding VAT”. VAT-on paperwork is unchanged. The home button says “Try free, sign up to send”, and the Demo Mode menu link is gone (`/try` stays). The public price is one sentence: “The first 100 users get 12 months free, even after beta ends. After that it's £9.99/month or £99/year.” No database migration. Do not describe the founder as a tradesman.
- [x] **Customer mobile and email on the quote**: `client-phone` and `client-email` inputs under Client Name. `publishQuote` calls `customerForQuote` (`lib/quote-customer-rules.mjs`) before `saveQuote`: link a chosen or same-name customer (same name with a different mobile makes a new one), fill blanks, update a chosen customer's mobile or email, or create one with `saveCustomer`. No database migration.
- [x] **Send by text, and Send before the first save**: `getSmsShareUrl` in `lib/share-rules.mjs` builds `sms:+44…?&body=` with the WhatsApp quote message. The quote editor has Send by text under Share on WhatsApp. The phone bottom bar's Send shows from the start and opens a WhatsApp / Text message choice; both save the quote online first (`publishQuote`). No database migration.
- [x] **Deposit covers and stage payments**: The quote editor has Deposit covers (placeholder “Materials and first-week labour”), prefilled from Settings, and optional stage rows (label, percent of the total, when due) with the pounds for the price on screen. Deposit % plus stage % cannot pass 100; the rest is “Balance due on completion”. The customer page, printout, accept box, and accepted banner show the schedule. No stages keeps today’s deposit wording. Amounts follow the chosen Standard, Better, or Premium total. Accept stays the only green primary button. Helper `lib/payment-schedule.mjs`. Migration `builderbot-app/supabase/migrations/20261202120000_quote_payment_schedule.sql` (file only; apply in the Supabase SQL editor after Michael says yes). Until it runs, quotes and Settings still save, and the schedule stays on this phone.
- [x] **Owner cannot accept their own quote**: `/q/[id]` shows a preview with no Accept or Decline when the quote is in this browser's list or the GET says `isOwner` (signed-in owner, checked with `quoteOwnerId` and `getSignedInUserId`). POST `/api/quote/[id]` returns 403 for the signed-in owner. Accept and decline send the auth header. A signed-out trade on another browser still sees the customer view. No database migration.
- [x] **Customer quote phone total**: On a phone, the customer link leads with the job and a large total (the chosen Standard, Better, or Premium price, or “from” the lowest until one is picked) and how many days it is valid. The lines and the total at the bottom stay. Accept is the only green button. WhatsApp, print, questions, and decline stay as outline buttons. The typed acceptance box is unchanged. No database migration.
- [x] **Invoice send, paid, and undo**: Send invoice on WhatsApp (`app/invoices/[id]/InvoiceEditorClient.tsx`) is a link to the WhatsApp share URL that also marks a draft Sent. Mark as paid asks first and sits apart from the send buttons. A paid invoice has Undo paid, which uses `markInvoiceUnpaid` in `lib/invoice-rules.mjs` (back to Sent, nothing paid, full balance due). The customer quote's step 4 says Start date, not Scheduled. No database migration.
- [x] **Quicker AI quotes**: The generate route asks for `tierChanges` (and its prompt) only when `tiers` is true, and asks for a 2 to 4 sentence scope. A one-price quote that later switches on Standard, Better, Premium uses the trade list for the bullets. `GEMINI_REQUEST_TIMEOUT_MS` is 55 seconds and the three AI routes set `maxDuration = 90`, after a 30 second deadline came back as `http_504` (Sentry CHUFFED-QUOTES-4). No database migration.
- [x] **Rebooking reminders**: A job carries `rebookDue` (YYYY-MM-DD, London) and `rebookMonths`. Set on a paid invoice (records an Invoiced job if none is linked) or on a Completed or Invoiced job on the customer page, with 6, 12, or 24 months (`components/jobs/RebookPicker.tsx`). The dashboard card `components/dashboard/RebookDue.tsx` lists reminders overdue or due within 30 days, with a WhatsApp message, Booked (one interval on from the old due date, or from today if that has passed), and Stop reminding. Rules and message are in `lib/rebook-rules.mjs`. Nothing is sent by itself. Apply `builderbot-app/supabase/migrations/20261126120000_job_rebook_reminders.sql` in the Supabase SQL editor. Do not apply it from the app. Before it runs, jobs save without the two columns.
- [x] **AI quotes use Gemini 3.6 Flash**: With `GEMINI_MODEL` unset, generate, expand, and the guest demo ask for `gemini-3.6-flash` at the minimal thinking level and wait 30 seconds. `gemini-3.5-flash` is deprecated and was being routed onwards, and a 20 second deadline came back as `http_504`, so the quote silently used the rough estimate. A 404, 429, 503, 504, timeout, or bad JSON still falls back. Sentry titles that warning `AI quote fallback: <route> <code>` and groups by route and code. The three routes can run for 60 seconds. No database migration. Do not change the live `GEMINI_MODEL` setting from the app.
- [x] **Day rate calculator easier to find, and chosen rates stay put**: Day rate replaces Pricing in the top menu and phone tab bar. The dashboard has a short day rate card and the margin calculator links to the tool. `ratesSetByHand` in pricing memory stops a saved quote changing a rate set in the calculator or Settings. The calculator handles impossible days off, non-rises, typed costs on a trade change, and says materials count towards the VAT threshold. No database migration.
- [x] **Materials, labour, and an optional call-out fee**: The customer quote, try-it preview, printout, WhatsApp card, and invoice show a Materials total and a Labour total above Subtotal / VAT / Total. Services/Other is shown only when a line of that type has a price. A £0 row is hidden. VAT is unchanged (prices ex VAT, 20% when registered, otherwise “Not VAT registered - no VAT charged”). Standard, Better, and Premium still add up: the 15% and 30% extras stay on the net. An older line with no type counts as materials. Settings has an optional call-out fee next to the day rate, saved in this browser with the other rates. It is not added until the trade taps Add call-out fee, which puts one labour line on the quote or invoice. The price-list picker offers the same tap. No database migration.
- [x] **VAT on quotes and invoices**: Settings has a VAT registered switch, off by default, and an optional UK VAT number (GB and 9 digits, or the 9 digits alone). Entered and AI prices are excluding VAT. A registered quote or invoice shows Subtotal (ex VAT), VAT (20%), and Total inc VAT, plus the VAT number when it is set. Standard, Better, and Premium stay 15% and 30% of the net, then VAT. If they are not registered, the paperwork says “Not VAT registered - no VAT charged”. An older quote with no flag is shown as not registered. A quote already saved with VAT on still shows VAT. Migration `builderbot-app/supabase/migrations/20261105143000_vat_default_not_registered.sql` only changes the default for a new row. The app works if it is not applied. Do not apply it from the app.
- [x] **What changes is only a real upgrade**: Better and Premium drop points that describe ordinary work (dust sheets, masking, a clean-up, or “included as standard”). Those can stay on Standard. If too few real differences remain, the trade list is used. Prices are unchanged. No database migration.
- [x] **Tier differences on Standard, Better, and Premium**: The customer link and the no-account preview list what Standard includes and what Better and Premium change, in short plain points (materials, prep, coats, finish, extra items). The AI schema asks for those points. A rough quote uses a trade list, including decorating when the customer supplies the paint. The extra is still 15% and 30% of the net. Older quotes with no list still render. No database migration.
- [x] **Customer quote acceptance, progress colours, link loading, and email share**: The terms tick box stays visible, and “Tick the box to agree to the terms.” sits under it. Finished progress steps are green, the current step is dark, later steps are grey, and red is only for declined or expired. `/q/[id]` shows “Opening customer link…” while it loads. Send by email saves the quote and opens the phone’s email app with the quote link. No database migration.
- [x] **Fallback quotes, sitemap, pricing copy, and live dictation**: A rough quote follows the selected trade and repair words before a room or material word. “Replace 5 tiles” for Roofing is a roof repair. “Unblock kitchen sink and replace trap” for Plumbing is a small plumbing repair, not a kitchen fit. Anything else small is a call-out. Sitemap, pricing, try-it, and the van demo use `https://www.chuffedquotes.co.uk`. `/site.webmanifest` serves the home-screen manifest. Email sign-in pages stay browser pages. Unfinished speech shows in grey in the notes box and is added once when the phrase is finished. No database migration.
- [x] **AI limits, photo checks, and typed acceptance**: If the database rate-limit or hourly AI quota check errors, the same limit is applied in this server’s memory (per address, and per account). A database fault does not allow unlimited AI calls and does not refuse every quote. An AI request is capped in size. Each photo is checked by its file bytes (JPEG, PNG, GIF, or WebP), and the quote builder shows a plain-English error. A customer accepts by typing their name. That acceptance can be stored as a row that cannot be edited or deleted (name, time, network address, total, chosen option). Apply `builderbot-app/supabase/migrations/20261030120000_typed_acceptance_record.sql` in the Supabase SQL editor. Do not apply it from the app. Accepting a quote still works before that SQL is applied.
- [x] **Business details save more than once**: The first Settings save creates the profile. Later saves update that same account row (`owner_id`), so a second or third edit reaches the database and is there on another device. A failed cloud save is shown as an error. Day rate, hourly rate, and markup stay in this browser. No database migration.
- [x] **Clearer new quote**: The job box is at the top (“What is the job?”, placeholder “New boiler fit”). Add from my price list opens a picker on the quote. Discard quote deletes the draft and does not offer it back. Drafts can also be deleted from the quote list, the dashboard, and a customer.
- [x] **Price list on the quote, and number boxes that can be cleared**: Build the quote uses a matching saved price and the Settings day or hourly rate. Matching lines say “From your price list”. The quote editor has Add from my price list. Quantity, rate, and Settings number boxes can be emptied while typing, so a lone 0 is replaced instead of becoming 050. No database migration.
- [x] **Sign-in code and Edge on Android**: The sign-in email has a button and a code of 6 to 10 digits (this project sends 8). The sign-in page accepts that code and says the email has both. Typing it signs you in. The tap-to-sign-in page is a normal browser page, so Edge on Android no longer asks to open the Edge app, and the guest banner and cookie banner are not on that page.
- [x] **PostHog events and the phone try-it page**: PostHog’s own `token` and `$` fields survive the privacy check, so events are no longer dropped. Names, emails, phones, job notes, and other secrets are still removed. `/try` also counts `demo_build_clicked` (example button or not), `demo_quote_generated`, and `demo_build_failed` (`empty_input`, `daily_limit`, or `ai_error`), only after Accept, with no job text. Signed-out visitors do not see the bottom tab bar on public pages. The try-it phone screen leads with the example buttons and the job notes. The cookie banner is a shorter row.
- [x] **My price list**: A signed-in tradesperson can add, edit, and delete their own prices at `/settings/prices` (name, unit, pounds). Those prices, and prices already typed on a quote, live in `price_memory` and are sent with an AI quote so the draft uses them and fills in the quantities. Guests on `/try` do not save or send a price list. No database migration. The home page and `/try` say the day rate and price list are used once they are saved, and that the try-out itself uses example prices.
- [x] **Quick van demo**: The home page and `/walkthrough` play five finished clips in one voice (`step-1.mp3` to `step-5.mp3`, about 32 seconds together). Each step waits until its clip ends. Sound starts on a tap, stops after the last step, and stops when the popup closes. The on-screen words match the app: the customer types their name, prices are an example, and the sample bank details are obviously fake. The headline says a couple of minutes. The fuse-board example and consumer-unit template say EIC, not EICR.
- [x] **Try a quote with no account**: `/try` lets a visitor type notes or tap a decorating, plumbing, or electrics example and see Standard, Better, and Premium plus a customer-page preview under “Your Business Name”. Nothing is saved, emailed, or given a public link. Five builds a day per network address, using the existing Supabase rate limit, with the same AI output checks. After sign-up the quote is waiting in the builder. The signed-in route is unchanged. No database migration. PostHog counts `demo_started`, `demo_build_clicked`, `demo_quote_generated`, `demo_build_failed`, and `demo_signup_clicked` only after Accept. Job notes are not sent.
- [x] **README, changelog, and agent docs rule**: Root `README.md` and `CHANGELOG.md` describe the product as it is. Later changes update both in the same pull request. Antigravity reads `GEMINI.md` and `.agents/rules/keep-docs-updated.md`.
- [x] **AI rate limits and quote numbers**: AI quoting calls the rate-limit and hourly quota checks with the service-role client. A later change uses this server’s memory when that check errors, instead of allowing the request. A real “limit reached” answer still stops it. New quotes get their own reference instead of the shared BB-1041 sequence. An old number that already belongs to another account is given a new reference on save. Existing quotes, customer links, and invoices stay on their current ids. No database migration.
- [x] **Sentry errors and PostHog counts**: Error reports go to Sentry only when `NEXT_PUBLIC_SENTRY_DSN` is set, with a low trace sample and personal details stripped out. PostHog starts only after Accept, stays off without its key and host, and does not record customer quote or invoice pages. The privacy notice names both.
- [x] **Invoices, saved templates, and the old domain**: A sent or accepted quote can become an invoice (INV-0001 onwards) with the chosen price, VAT, and payment details from Settings. Invoices can be edited, shared, printed, and marked paid. A quote’s lines can be saved as a private template. Requests to tradematequotes.co.uk permanently redirect to the same path on www.chuffedquotes.co.uk. Apply `builderbot-app/supabase/migrations/20261021140000_invoices_templates_public_link.sql` before that code is merged.
- [x] **Clearer landing, phone quote editor, and customer quote**: Signed-out visitors get a one-line explanation, three steps, a short feature list, a free-beta sign-up, and a FAQ. The quote editor’s phone layout keeps large tap targets, a sticky save action, and totals that stay on the screen. The customer quote and its printout use a clearer letterhead, labelled line prices, and the same accept flow.
- [x] **AI quote checks, durable limits, and one view per day**: Gemini line items and scope text are checked before they are used. A broken reply falls back to the rough estimate, and prices stay inside the existing limits. API rate limits are stored in Supabase so a new server does not reset them. The same phone opening a quote again within a day does not add another view. Apply `builderbot-app/supabase/migrations/20261021110000_rate_limits_and_view_dedupe.sql` before that code is merged.
- [x] **Draft recovery, AI quota, and printable quotes**: A quote being written is kept in this browser and offered back after a refresh or a closed tab. Signed-in drafts also upload when the signal returns. AI builds stop after 30 an hour, and a failed quota check refuses another build instead of ignoring the limit. Printed quotes wrap long lines, split a long list across pages, and format pounds with pence. Accepted quotes no longer invent a bank name or sort code.
- [x] **Business name, privacy, sample quote, and tap-to-sign-in**: Quotes are not sent until a real business name is saved. Privacy and terms describe the live beta. The homepage example matches the en-suite quote, and the free-beta offer matches the terms. Email links open /auth/confirm and are only used when the person taps.
- [x] **Customer sign box**: Accept and decline errors show inside the box. A quote with Standard, Better, and Premium can be chosen there, and the signed confirmation appears after the quote is saved.
- [x] **Phone test fixes**: A real customer link opens again. The public lookup uses `get_public_quote`, which the anon key may call, because row security hides the quotes table from that key. Save and WhatsApp send the lines on the screen, and Good/Better/Best are built from those lines. The quote editor fits a 360px-wide phone. Sign-in leads with the email link.
- [x] **Quote link preview picture**: A customer’s WhatsApp card uses that quote’s own picture, not the general site card. A link that is not a real quote returns a not-found page.
- [x] **Quote cards, views, prices, and options**: Each customer link can show its own WhatsApp preview. Opening the quote is counted in Supabase, with a reminder on WhatsApp after three days. Edited prices are remembered for the next similar line. A quote can offer Standard, Better, and Premium, and the customer picks one.
- [x] **Email link sign-in**: The default Supabase magic-link email only contains the link, so tapping that link signs the person in and opens the dashboard. A 6-digit code can still be typed in when the email shows one. Password sign-in stays.
- [x] **Live-site audit fixes**: Customer links are only offered after the quote is saved online (guests are asked to sign in). The “this browser only” banner waits until the page has loaded, so it no longer breaks the page. Link previews, page titles, a 16px mobile text size, local QR codes, a once-only cloud sync, and a tighter rough estimate are in. AI quoting stays signed-in only. Database grants, row rules, and indexes are in `supabase/schema.sql` and a re-runnable migration.
- [x] **Configurable Gemini model**: Quote generation and scope expansion share one model setting (`GEMINI_MODEL`, default `gemini-3.6-flash`). New Google keys no longer accept `gemini-2.5-flash`. If Gemini returns 404, 429, 503, 504, times out, or sends unusable JSON, the quote falls back to the existing rough estimate instead of an error.
- [x] **Homepage sample quote spacing**: Qty, rate, and line total on the landing-page quote preview each have a label and their own column, so the prices no longer run together on a phone.
- [x] **Free public beta**: One product name in `lib/brand.mjs` (Chuffed Quotes), empty start instead of fake customers, AI only for signed-in users, card payments switched off, quote accept rules, pinch-zoom, and layout that stays on the page at phone, tablet, and desktop widths.
- [x] **Voice-first homepage**: Talk or type on the home page, a short notes-to-quote animation, a founding-member offer (first 100 sign-ups, free for 12 months), and a Share on WhatsApp button for the customer link. Customer-facing copy uses plain British spelling.
- [x] **Owner details on privacy and terms**: Public pages name Michael Boylen and the contact email. The old bracket placeholders are gone.
- [x] **Project Scaffolding**: Initialized Next.js App Router app with TypeScript and Tailwind CSS.
- [x] **Navigation & Shell**: Created unified responsive navigation (`components/AppNav.tsx`) with desktop header and thumb-friendly mobile bottom navigation bar.
- [x] **Landing Page & Comparison**: High-converting trade landing page with a side-by-side contrast section (`app/page.tsx`).
- [x] **Unified Persistence Layer (`lib/storage.ts`)**: Central client data repository managing real Customers, Quotes, Line Items, and computed Dashboard KPI metrics.
- [x] **Real Customer Management CRM (`app/customers/page.tsx`)**: Add, edit, and delete real customers with company, phone, email, address, notes, and 1-click quote creation.
- [x] **Connected Quote Builder (`app/quotes/QuotesClient.tsx`)**: Select real customers from directory, add custom line items, calculate margins, and save permanent quotes (`BB-1043`).
- [x] **Voice-to-Quote Dictation**: Integrated speech recognition with visual listening indicator for hands-free quoting in vans.
- [x] **AI Job Description Assistant**: "✨ Expand to Professional Scope" button turns raw notes into contract-grade trade specifications.
- [x] **1-Click High-Priority Quote Templates**: 5 fully itemized trade templates (Kitchen Renovation, Bathroom Installation, Roof Repair, Block Paved Driveway, Combi Boiler Replacement).
- [x] **Materials & Labour Margin Calculator**: Built-in pricing estimator for Net Materials + Markup % + Days x Day Rate + Waste/Skip.
- [x] **Customer Acceptance Page (`/q/[id]`)**: Full public client-facing page with contractor accreditation badges, typed acceptance, confirmation, and decline feedback linked to storage.
- [x] **Live Dashboard Metrics (`app/dashboard/page.tsx`)**: Real-time KPI metrics (Quotes Sent, Won Contract Value, Win Rate %, Pending Value) dynamically calculated from stored quotes.
- [x] **Repository & CI/CD**: Verified with clean Next.js 16 build and pushed to GitHub (`wazzheed79/builderbot`).
- [x] **Business Profile & Branding System (`app/settings/page.tsx`, `lib/storage.ts`)**: User-editable profile for company details, trading name, bank details for wire deposits, and legitimate trade accreditations (removed the hardcoded sample company and one-tap fake registration badges).
- [x] **Real Server-Side Gemini AI Endpoints (`app/api/quote/generate`, `app/api/quote/expand`)**: Official `@google/genai` SDK integration with strict JSON schemas, providing intelligent itemization, market rates, and contract-ready scopes. The model id is shared (`lib/gemini.mjs`, default `gemini-3.6-flash`) and a failed call falls back to the rough estimate.
- [x] **Supabase Multi-Device Cloud Sync (`lib/supabase.ts`, `app/api/quote/[id]`, `supabase/schema.sql`)**: Postgres tables with RLS and public token resolution allowing clients on any smartphone or browser to view, accept, and sign quotes remotely.
- [x] **Clean Zero-Warning Production Build**: Resolved all 14 ESLint errors and Next.js 16 partial prerendering issues.

---

## 🗺 Official Product Roadmap

### Phase 1: Core Quoting & Foundations
- [x] Responsive trade app shell & mobile navigation
- [x] Landing page with the old way compared with Chuffed Quotes
- [x] Unified persistence layer for Customers, Quotes, and Metrics
- [x] Real Customer Management (CRM)
- [x] Real Quote Builder with Customer linking & saving
- [x] Voice-to-Quote mic dictation in quote form
- [x] AI Job Description Scope Expander
- [x] 1-Click Quote Templates (Kitchen, Bathroom, Roof, Driveway, Boiler)
- [x] Labour & Materials Margin Calculator
- [x] Customer Shareable Link & Digital Acceptance Page (`/q/[id]`)
- [x] Live Dashboard KPI Metrics (Win rate, Won value, Pipeline)
- [x] **Business Profile & Branding System** (Custom trade accreditations, bank deposit instructions, terms & conditions)

### Phase 2: Trade Intelligence & Speed
- [x] **Supabase Database Cloud Architecture** (Multi-device public tokens, schemas, and live API route)
- [x] **Real Gemini API Endpoints** (Official `@google/genai` SDK parsing voice and notes into structured JSON)
- [x] **Customer Profile Detail Page** (`app/customers/[id]` — quotes, jobs, and invoices for that customer)

### Phase 3: Conversions & Pipeline
- [ ] **Stripe Deposit Collection** (Collect 20% or custom deposit directly upon customer signing)
- [ ] **Job Pipeline Kanban Dashboard** (Lead → Quote Sent → Accepted → In Progress → Completed → Paid)
- [x] **Site Photo Attachments** (photos on a quote, compressed in the browser, and optional photos sent with an AI draft)
- [ ] **Calendar & Scheduling Integration** (Project start dates, completion milestones)

### Phase 4: Full Automation & Scale
- [ ] Native Mobile App (home-screen PWA install already works; a store app is still to do)
- [ ] Trade Supplier Material Cost Integrations (Screwfix, Toolstation pricing lookups)
- [ ] WhatsApp & SMS automated quote delivery and reminder follow-ups
- [ ] Revenue analytics & tax summaries

## Ideas & Future Improvements
- [ ] Carry the days and materials from the calculator's Price a job box into a new quote.
- [ ] Add an optional yearly materials figure to the calculator's VAT check.
- [ ] Save the Settings day rate, hourly rate, and material markup on the account, so they are there after a sign-in on another phone. They are only in this browser today.
- [ ] Show a short per-account quote number on the paperwork (BB-1042 for that tradesperson) while the stored id stays unique across accounts.
- [ ] Turn on Supabase leaked-password protection. It is off, and the login page still offers a password. Dashboard setting only.
- [ ] Set `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` on Vercel so source maps upload. The token stays out of git.
- [x] Fix React hydration warning #418 on `/quotes`. The quote summary date is now filled in after the page loads (`useTodayIso`). Check Sentry to confirm the warning has stopped.
- [ ] If #418 still shows: `components/quotes/MarginCalculator.tsx` reads saved prices from this browser in its first render. Read them after load instead.
- [ ] Give invoice numbers out from the database, per account. Today the next INV number comes from the invoices on this phone, so a new phone can repeat INV-0001.
- [ ] Email the trade a weekly list of rebookings due (needs a scheduled job and an email sender). Today the reminder is only on the dashboard.
- [ ] Offer the rebook reminder straight after Mark as paid, and suggest the interval from the job (boiler service 12 months, gas safety 12 months).
- [ ] When a quote is accepted, make a job for it automatically with no start date, and ask the trade to set one.
- [ ] Rename the quote-builder toggle from “Good, Better, Best” to “Standard, Better, Premium” so it matches the option labels.
