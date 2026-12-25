# Chuffed Quotes

[![CI](https://github.com/wazzheed79/builderbot/actions/workflows/ci.yml/badge.svg)](https://github.com/wazzheed79/builderbot/actions/workflows/ci.yml)

Chuffed Quotes turns rough job notes into a professional, itemised quote. A tradesperson talks or types the job, checks the prices, and sends a link. The customer opens it on their phone, picks a price if they were offered a choice, and accepts by typing their name. A sent or accepted quote can then become an invoice.

**Live site:** [https://www.chuffedquotes.co.uk](https://www.chuffedquotes.co.uk)

The old addresses `tradematequotes.co.uk` and `www.tradematequotes.co.uk` permanently redirect (HTTP 308) to the same path on the live site. The product was previously called TradeMate, and before that BuilderBot. The GitHub repository is still named `builderbot`. The product name itself lives in `builderbot-app/lib/brand.mjs`.

The first 100 users get 12 months free, even after beta ends. After that it's £9.99/month or £99/year. Card payments are switched off.

## Key features

- Talk or type the job. The quote builder and the home page use the phone’s speech recognition where the browser allows it.
- A short van demo on the home page and at `/walkthrough`. Five recorded clips, all in the same voice, play in order. Together they last about 32 seconds. Sound starts when you tap, each step waits until its clip ends, and it stops after the last clip. The pictures are sample data, not a real customer or business.
- Anyone can try a quote with no account at `/try`. They type notes, or tap a decorating, plumbing, or electrics example, and see Standard, Better, and Premium plus a preview of the customer page. The business name on that preview is “Your Business Name”. It is not saved, and it cannot be sent or emailed. After they create a free account, that quote is waiting in the quote builder.
- Signed-in users can ask Google Gemini to turn notes (and optional site photos) into line items and a scope. The reply is checked before it is used. A failed, empty, or unusable reply falls back to a labelled rough estimate. The try-it page uses the same check. A guest is limited to five builds a day from one network address. The signed-in hourly cap is unchanged.
- Every quantity and rate can be edited. A price or quantity box can be cleared while typing, so a 0 does not stick to the next number. A signed-in tradesperson can save a price list (name, unit, and price in pounds) under Settings. Build the quote uses a matching saved price, and the day rate or hourly rate from Settings. On the quote, Add from my price list puts a saved price on as a line. The try-it page does not save or use a price list.
- One total, or three choices labelled Standard, Better, and Premium. Each price lists what is included, or what changes from the price below, in short plain points. The prices themselves are unchanged by that list. An older quote with no list still shows the prices. The customer picks one.
- Customers, a business profile (name, logo, terms, bank details), and a dashboard of quotes sent, won value, and win rate.
- A customer link with its own WhatsApp preview. The customer can accept or decline without an account. Views are counted, and the same phone opening the same quote again within a day counts once.
- A WhatsApp share message, and a reminder the tradesperson can send after three days.
- Printable quotes and invoices (the browser’s Print / Save as PDF). Long lines wrap, and pounds show pence.
- A sent or accepted quote can become an invoice (`INV-0001` onwards for that account). Invoices can be edited, shared, printed, and marked paid.
- Quote lines can be saved as a private template. Five built-in trade templates are also available (kitchen, bathroom, roof, driveway, boiler).
- A materials and labour margin calculator.
- Drafts are kept in the browser and offered back after a refresh. Signed-in drafts also upload when the connection returns. Discard quote, or Delete on a draft in the list, throws that quote away so it is not offered back.
- Quotes are not sent until a real business name is saved. Accepted quotes show bank details only when the tradesperson has saved them.
- Sign-in by email link (opened on `/auth/confirm` when the person taps) or by email and password, with a Forgot password? link that opens `/reset-password`. The email also has a code of 6 to 10 digits, which can be typed on the sign-in page.

## How it works

1. **Describe the job.** On a new quote, the first box is “What is the job?”. Talk or type a few rough notes, such as “New boiler fit”. The home page and the try-it page work the same way. The try-it page needs no account.
2. **Check the prices.** The app builds an itemised list. A matching price from My price list is used, and labour uses the day rate or hourly rate from Settings. A line that used a saved price says so. You can also tap Add from my price list. Change any line. Send one price, or Standard, Better, and Premium. Those three prices list what is included, or what changes from the price below.
3. **Save and send.** Sign in, save the quote, then share the link or a WhatsApp message. Until it is saved online, the quote stays in that browser.
4. **The customer decides.** They open the link, read the quote, choose an option if one was offered, and accept or decline. They do not need an account.
5. **Invoice.** After the quote is sent or accepted, turn it into an invoice and share or print that too.

New quotes get their own reference (`BB-` plus eight characters). An older shared number such as `BB-1041` is left as it is, unless that same id already belongs to another account, in which case it is given a new reference on save.

## Tech stack

| Piece | What it is |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Icons | `lucide-react` |
| Data and sign-in | Supabase (Postgres, Auth, Storage). The live project is in the EU (London). |
| AI | Google Gemini through `@google/genai`. Default model `gemini-3.6-flash`, overridable with `GEMINI_MODEL`. |
| Hosting | Vercel |
| Errors | Sentry, only when `NEXT_PUBLIC_SENTRY_DSN` is set |
| Usage counts | PostHog, only after the visitor taps Accept on the cookie banner |
| Payments | Stripe code is in the repo. Card payments are switched off in this beta, and the Stripe keys are left blank. |
| Tests and CI | Node’s built-in test runner. GitHub Actions workflow **CI**, job **Lint, Test & Build**. |

## Project structure

```
builderbot-app/                 The Next.js app
  app/                          Pages and API routes
    q/[id]/                     Public customer quote
    i/[token]/                  Public invoice
    api/quote/                  AI generate, AI expand, save, and view counts
  components/                   Navigation, quote editor pieces, consent banner
  lib/                          Quote rules, storage, Gemini, Supabase, brand
  supabase/schema.sql           Full database for a new project
  supabase/migrations/          Incremental SQL for a database that already exists
  scripts/                      Optional local Reddit and X helpers (not part of the website)
  test/                         Unit tests (node --test)
.github/workflows/ci.yml        Lint, Test & Build
```

The product name, tagline, and owner contact are in `builderbot-app/lib/brand.mjs`.

## Local setup

You need Node.js 20 (the version CI uses).

```bash
cd builderbot-app
cp .env.example .env.local
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Copy names into `.env.local`. Put real values only in that file or in the host’s environment settings. `.env.example` shows placeholders. Do not commit real keys.

| Name | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Optional. Blank keeps the app on rough estimates. |
| `GEMINI_MODEL` | Optional model id. Default `gemini-3.6-flash`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (browser). |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only. Used for rate limits and the AI quota. |
| `NEXT_PUBLIC_APP_URL` | Optional public site address, with no trailing slash. |
| `NEXT_PUBLIC_FEEDBACK_EMAIL` | Optional. Blank uses the owner email in `lib/brand.mjs`. |
| `STRIPE_SECRET_KEY` | Leave blank. Card payments are off. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Leave blank. |
| `STRIPE_WEBHOOK_SECRET` | Leave blank. |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional. Blank means no error reports. |
| `SENTRY_ORG` | Optional. Needed only to upload source maps. |
| `SENTRY_PROJECT` | Optional. Needed only to upload source maps. |
| `SENTRY_AUTH_TOKEN` | Optional. Server only. Needed only to upload source maps. |
| `NEXT_PUBLIC_POSTHOG_KEY` | Optional. Blank means no usage counts. |
| `NEXT_PUBLIC_POSTHOG_HOST` | Optional. Use the EU host for this site. |
| `REDDIT_CLIENT_ID` | Optional. Only for `scripts/reddit-assistant.mjs`. |
| `REDDIT_CLIENT_SECRET` | Optional. Only for that script. |
| `REDDIT_USERNAME` | Optional. Only for that script. |
| `REDDIT_PASSWORD` | Optional. Only for that script. |
| `X_API_KEY` | Optional. Only for `scripts/x-assistant.mjs`. |
| `X_API_SECRET` | Optional. Only for that script. |
| `X_ACCESS_TOKEN` | Optional. Only for that script. |
| `X_ACCESS_SECRET` | Optional. Only for that script. |

AI quoting runs for signed-in users. Each account can run 30 quote builds and 30 scope rewrites in a rolling hour. A guest on `/try` can run 5 builds a day from one network address. Those counts live in Supabase. If that database check fails, the same limit is applied in the server’s memory for that address or account. The first requests in the window still go through. The limit still stops the next one. A stored “limit reached” answer still stops the build. It does not leave the helper open with no limit. If Gemini returns an error (including 404, 429, 503, or 504), times out (30 seconds), or sends unusable JSON, the quote uses the rough estimate.

An AI quote request, including photos, cannot be larger than about 1.8 MB. Each photo must be a real JPEG, PNG, GIF, or WebP, and each one must be smaller than about 350,000 characters. The quote builder shows the plain-English message if a photo is too big or is not a real image. The try-it page does not send photos.

`E2E_BASE_URL` is read by `builderbot-app/test/e2e-live-check.mjs` when you point that script at a deployed site. It is not required for `npm test`.

## Scripts

Run these from `builderbot-app/`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Local development server |
| `npm test` | Unit tests (`node --test test/*.test.mjs`) |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `npm start` | Serve the production build |

Two optional local helpers live next to the app and are not started by the website or by CI:

```bash
node scripts/reddit-assistant.mjs --help
node scripts/x-assistant.mjs --help
```

## Deployment

The live site is hosted on Vercel. Merging to `main` is what ships a new version. Wait until the Vercel deployment says Ready, then use [https://www.chuffedquotes.co.uk](https://www.chuffedquotes.co.uk).

**New Supabase project:** in the SQL editor, run the whole of `builderbot-app/supabase/schema.sql`. That file is the current database, including quotes, invoices, templates, rate limits, and view counting.

**Database that already exists:** run any file in `builderbot-app/supabase/migrations/` that has not been applied yet, in filename order. Those files are safe to run more than once. A fresh project that has just run `schema.sql` does not need them again. The typed-acceptance migration is `builderbot-app/supabase/migrations/20261030120000_typed_acceptance_record.sql`. Apply it in the Supabase SQL editor when you are ready. Until then, accepting a quote still works. After it is applied, each acceptance is also stored as a row that cannot be edited or deleted. The VAT default migration is `builderbot-app/supabase/migrations/20261105143000_vat_default_not_registered.sql`. It is optional. Quotes and invoices work if you leave it. It does not change prices already saved.

Set the environment variable names from the table above in Vercel. Leave every Stripe variable blank. Sign-in emails are sent from `hello@chuffedquotes.co.uk`. The privacy notice names Resend as the sender. That mail setup is in Supabase, not in this repository.

A longer click-by-click list for a first deploy is in [BETA_SETUP.md](BETA_SETUP.md).

## Monitoring, analytics, and privacy

- **Sentry** receives an error report only when `NEXT_PUBLIC_SENTRY_DSN` is set. Tracing is sampled at 10%. Names, email addresses, phone numbers, addresses, and quote wording are removed before the report is sent. Sentry does not record the screen. Source-map upload runs only when `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` are all set. Otherwise the upload is skipped and production stack traces stay minified.
- **PostHog** starts only after the visitor taps Accept on the cookie banner. It stays off when the key or the host is missing. Customer quote pages (`/q/…`) and customer invoice pages (`/i/…`) are not recorded. A signed-in account is counted by id. The try-it page can count that the page was opened, that Build was tapped (and whether an example was used), that a quote was shown, that a build failed because the notes were empty, the daily limit was hit, or the helper failed, and that sign-up was tapped. It does not send the job notes. The intended host is the EU one (`https://eu.i.posthog.com`).
- The public notice is at `/privacy` on the live site. It names the owner, what is stored, sign-in email, Gemini, Sentry, and PostHog. It is a plain-language beta notice, not legal advice.

## Progress / Changelog

Dates are the dates on the commits. The same history, in [Keep a Changelog](https://keepachangelog.com/) form, is in [CHANGELOG.md](CHANGELOG.md).

### 25 December 2026

- The labour line says the days once, and Better and Premium points say “we” and “you”.
- Dashboard and customer figures leave out demos, count expired quotes, and ignore draft invoices. Premium no longer charges twice for the same kind of upgrade. Saved bank details reach unpaid invoices, overdue invoices show reminders, and the false “Recover it?” message is gone.

### 24 December 2026

- AI quotes always use British spelling (aluminium, colour, grey).
- Labour wording matches the hours billed when more than one person is on the job, the scope changes with Standard, Better, or Premium, the rough estimate bills everyone named in the notes, and try-it prices no longer change on a refresh.

### 22 December 2026

- Quotes can say what the price assumes and what is not included (after the 20261222120000 migration), quotes with no written scope show what's included from the job lines, and overdue invoices get a one-tap polite reminder on the invoice and the dashboard.

### 21 December 2026

- Rates saved to the account (after the 20261221120000 migration), invoice numbers that no longer clash across phones, a one-tap review request on paid invoices, and the customer-page badge now opens /try with a tracking tag.
- Standard, Better, and Premium are written for the actual job, with a price on every upgrade, so Better and Premium add up line by line instead of a flat 15% / 30%. The older lists are kept for when the AI is unavailable.
- Tester fixes: your confirmed hourly or day rate now beats a general labour line in your price list; the same job notes give the same quote more reliably (fixed AI seed); radiator wording follows how many radiators and mentions a flush; the van demo uses the warm brand colours.
- Standard, Better, and Premium now follow the job. A one-switch quote does not offer downlights or sockets. A quote that replaces radiators and paints a room mentions both. Better and Premium still add 15% and 30%, but only on materials and services, so labour stays the same when the work is the same. The first quote asks you to confirm your hourly rate before it is priced. Expand keeps your original notes under the box. An empty builder says the draft is kept and to use Recover.

### 19 December 2026

- Better and Premium list only extras, so a quote that already prices TRVs and inhibitor does not say those items are added again. Save and Issue leaves the quote as a draft until it is shared. Share buttons work straight after saving. Send by email reports when no email app opens. The sign-in code box is visible as soon as the email is sent. The sign-in-before-you-share note hides after sign-in. A "1 day labour" note is shown as 8 hours on the quote.

### 17 December 2026

- Home page: tapping a 1-tap example, or Build this quote after typing the job, opens the try-it page and starts the quote. The usage-counts bar is a slim strip so it does not cover that box. Signed-out visitors on a wide screen see Pricing, Day rate, Sign In, and Try, not the account menu.

### 16 December 2026

- Email boxes spot common slips such as gamil.com and offer “Did you mean …@gmail.com?”. Send by email waits until a slip is fixed.
- No reminder prompt on an expired quote, and a one-tap They said no that closes an open quote as lost.
- Only the business name is needed to send a quote, and it can be typed on the quote itself. Name, address, phone, and email in Settings are optional.
- Try-it page: the usage counts bar no longer hides the sign-up bar, and the buttons and the preview's Accept say "Sign up free to send this quote".
- Stop no longer loses the last words you said (home page, try-it page, quote builder), and the try-it page stops saying Listening after Stop.
- The home page sample quote no longer flashes an empty panel, and the try-it small print is one short paragraph.
- Shorter home page first screen: headline, one line, and one Try a quote button, with the van demo and sign-up as links, the 12-months-free offer as one small line, and the talk-or-type box straight under it. The usage counts choice moved to a bar at the foot of the screen. Prompted by a TestMyBuild phone test.

### 15 December 2026

- Google sign-in: closing Google's window in the installed phone app no longer leaves the button stuck. The sign-in page frees it and says the sign-in was cancelled.
- Continue with Google on sign-in, hidden until `NEXT_PUBLIC_GOOGLE_SIGNIN=on` is set in Vercel after Google is switched on in Supabase. A try-out quote survives the Google round trip, a cancelled sign-in comes back to `/login` with a plain message, and in-app browsers are told to open Chrome or Safari. Email link and password sign-in are unchanged.
### 14 December 2026

- Home page: three real phone screenshots of the app (quote builder, customer quote, choosing a price) with sample data labelled as not real.
- Home page polish: one pricing section (same offer wording, “No VAT charged”, what you get), the offer no longer repeated in the hero list and footer, icons instead of emoji, chips that do not cut off, a monogram founder card, and the sample quote in a phone frame on larger screens. The calculator's year example drops the year from its dates.
- Polish pass, bugs first: radiator quotes get radiator wording for Standard, Better, and Premium (not tap repair wording), and a “double panel radiator” rough estimate is no longer a fence. The bars fixed to the foot of `/try` and the day rate calculator no longer cover content, and the `/try` bar hides while its sign-up card shows. `/try` and the quote builder show a clear waiting state while the AI writes. The sign-in page uses the site colours, says “Create your account” in that mode, and shows a message next to an empty or wrong field. The home page sample quote no longer overlaps on a narrow phone.
- An accepted quote is locked. The customer’s name, the date, and the version are shown on both the customer link and the tradesperson’s quote (“Accepted by Sarah Jenkins on 14 December 2026, version 1”). Changing it means a new version, which the customer has to accept again. Earlier versions stay available to the tradesperson. Accepting also shows a short 14-day cancellation note, and an optional tick if they want work to start inside those 14 days. That tick is shown to the tradesperson. Settings shows the same wording. It is not legal advice. Apply `builderbot-app/supabase/migrations/20261214120000_quote_acceptance_versions.sql` in the Supabase SQL editor only after you have said yes. Until then, a new version stays on this phone and the customer still sees the accepted quote.
- Customer quotes say “Pay £204.00 to book (20% of total incl. VAT)” when VAT is charged, or “(20% of total)” when it is not, including the printout and the accept box. The quote editor calls that row “To book the job” and says the percent is of the total, not the VAT rate.
- When no VAT is charged, customer paperwork shows one total and “No VAT charged (not VAT registered)”. It does not say “excluding VAT”. VAT registered quotes still show Subtotal (ex VAT), VAT (20%), and Total inc VAT.
- The home page button says “Try free, sign up to send”. The separate Demo Mode link in the menu is gone. `/try` is still there.
- The price is one sentence everywhere it is offered: “The first 100 users get 12 months free, even after beta ends. After that it's £9.99/month or £99/year.”

### 8 December 2026

- Customer mobile and email boxes on the quote. Saving or sending a quote now adds the customer to Customers (or links to the one already there), so WhatsApp and text go straight to their number. No database migration.
- Send by text. A quote can go out as a text message as well as WhatsApp, and on a phone the Send button at the bottom of the screen offers both before the first save. No database migration.

### 7 December 2026

- Forgot password. The Password tab on the sign-in page has a Forgot password? link. It emails a link that opens `/reset-password`, where the person types a new password twice. A signed-out visit to that page offers a new email. No database migration. In Supabase, Authentication → Emails → Reset Password, point the button at `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` so the link is used only when the person taps it. The default template also works, through `/auth/callback`.

### 2 December 2026

- A quote can say what the deposit pays for, and list stage payments (a name, a percentage, and when it is due). The customer sees the deposit, what it covers, each stage in pounds, and the balance due on completion. With no stages, the old deposit wording stays. Apply `builderbot-app/supabase/migrations/20261202120000_quote_payment_schedule.sql` in the Supabase SQL editor only after you have said yes. Until then, the wording stays on this phone.
- Opening your own customer link shows a preview. Only the customer can accept or decline, so a tap on Accept by the trade can no longer mark the quote won. The server refuses an accept or decline from the quote's signed-in owner too. No database migration.

### 1 December 2026

- On a phone, a customer quote leads with the job and a large total, and how long the price is valid. The itemised lines and the total at the bottom stay. A choice of Standard, Better, and Premium shows the chosen price, or “from” the lowest until one is picked. Accept is the green button. WhatsApp, print, questions, and decline stay, as outline buttons. No database migration.

### 28 November 2026

- Send invoice on WhatsApp opens WhatsApp with the invoice link and marks it as sent. Before, Send invoice only changed the status and sent nothing.
- Mark as paid asks first, and a paid invoice can be undone with Undo paid (mark as not paid).
- An accepted quote's last step says the trade will be in touch about a start date, instead of saying a date was agreed.

### 27 November 2026

- AI quotes are quicker. A one-price quote no longer asks for the Standard, Better, and Premium bullets, and the scope of works is kept to a few sentences. Gemini gets 55 seconds instead of 30 before the rough estimate is used.

### 26 November 2026

- Rebooking reminders. On a paid invoice or a finished job, choose 6 months, 1 year, or 2 years. A month before, the dashboard lists the customer under Due for a rebook, with a ready WhatsApp message, Booked (sets the next one), and Stop reminding. Nothing is sent by itself. Apply `builderbot-app/supabase/migrations/20261126120000_job_rebook_reminders.sql` in the Supabase SQL editor so reminders save online.

### 25 November 2026

- AI quotes use Gemini 3.6 Flash when no model is set. The try-it page, the quote builder, and the scope rewrite ask for the shortest thinking level and wait 30 seconds. If Google is busy, times out, or sends a reply the app cannot use, the rough estimate is still used. A fallback shows in Sentry under a clear name for that route and reason. No database migration.

### 18 November 2026

- The day rate calculator is a main tab on every screen size, with a short card on the dashboard and a link in the quote builder. Pricing moved out of the tab bar.
- A day or hourly rate you choose is no longer changed by saving a quote. The calculator also has clearer checks for price rises, impossible days off, and VAT on materials.
- Next.js and Sentry are updated to fix known security advisories.
- If a customer, job, invoice, or template does not save to the account, the app tries again, then shows a short "saved on this device, but not online yet" notice and tells Sentry. Before, it failed silently.
- New customers, jobs, and templates get random ids, so two accounts cannot clash.
- A failed AI quote is reported to Sentry with a short code (for example http_429) and does not use up the hourly AI allowance.
- AI limits for signed-in users are per account, IPv6 visitors are grouped per /64, and the try-it page has a shared cap of 500 AI quotes a day.
- New records and quote expiry dates use the London date, so nothing is dated yesterday just after midnight in summer.
- No database migration.

### 9 November 2026

- The customer’s quote, the printout, the WhatsApp card, the try-it preview, and the invoice show a Materials total and a Labour total above the usual subtotal, VAT, and total. Services or other work is listed only when the quote has that kind of line. A total of £0 is left off. VAT is unchanged: prices are before VAT, and a registered quote still shows VAT at 20%. Standard, Better, and Premium still add up to the same prices. An older quote still opens. No database migration.
- Settings has an optional Call-out fee (£), next to the day rate. It saves on this phone as you type. It is not put on a quote until you tap Add call-out fee, which adds one labour line. The same button is in Add from my price list. No database migration.

### 5 November 2026

- Settings has a VAT registered switch. It starts as no. You can add a VAT number (9 digits, with or without GB). Prices you type, and the AI prices, are before VAT. If you are registered, the quote, the customer’s link, the WhatsApp card, and the invoice show Subtotal (ex VAT), VAT at 20%, and Total inc VAT, plus the VAT number when you have entered one. Standard, Better, and Premium are still 15% and 30% extra on the price before VAT. If you are not registered, the customer sees the total and the line “Not VAT registered - no VAT charged”. An older quote that never recorded VAT is shown that way too. A quote that was already saved with VAT on still shows VAT, so a price you already sent does not change. There is a migration at `builderbot-app/supabase/migrations/20261105143000_vat_default_not_registered.sql`. You do not have to run it. It does not change existing quotes. The app works either way.

### 4 November 2026

- Standard, Better, and Premium now say what is different. On the customer link and on the no-account try-it, each price has short plain points: what Standard includes, and what Better and Premium change (the material, the extra prep or coat, the finish, or an extra item). The AI is asked for those points, and a rough quote uses a list for that trade. The extra price is still 15% and 30% of the net. A quote saved before this still shows the prices, with no invented list. No database migration.
- Better and Premium no longer list ordinary work as a change. Dust sheets, masking, a clean-up, and anything described as standard stay on Standard, where they belong. If the reply has too few real differences, the trade’s own list is used. The prices are unchanged.

### 1 November 2026

- If the AI quote is unavailable, the rough estimate follows the trade you selected and words such as replace, unblock, repair, or fix. A roofer replacing a few tiles gets a roof repair. A plumber unblocking a kitchen sink gets a small plumbing repair, not a full kitchen fit. A short repair that matches nothing else is a small call-out. The try-it page uses the same fallback.
- The sitemap uses `https://www.chuffedquotes.co.uk` on every address. The pricing page says the beta is free, then that a quote takes under 2 minutes, with no card and no paid plans. Pricing, try-it, and the van demo name that www address for search and link previews. `/site.webmanifest` works, and the email sign-in pages stay ordinary browser pages.
- Words you are still saying show in grey in the notes box, then join the notes when the phrase is finished.
- On the customer’s quote, the terms tick box stays visible if they try to accept without ticking it, and the message sits underneath. Finished progress steps are green, the current step is dark, and later steps are grey. Red is kept for a declined or expired quote.
- A customer link shows a loading screen while it opens. Send by email saves the quote and opens the email app on the phone, with the quote link in the message.

### 30 October 2026

- If the database rate-limit check fails, AI quoting uses this server’s own memory for the same limit (15 a minute per network address, 5 guest builds a day, and 30 an hour per account). It does not allow unlimited calls, and a database fault does not refuse every quote.
- An AI request has a size cap. Each photo is checked as a real image, and the quote builder shows a plain-English message if one is too big or is not a photo.
- A customer accepts a quote by typing their name. That is called a typed acceptance. After you apply `builderbot-app/supabase/migrations/20261030120000_typed_acceptance_record.sql` in Supabase, the name, time, network address, total, and chosen option are stored in a row that cannot be edited or deleted. Accepting a quote still works before that SQL is applied.

### 28 October 2026

- Business details save again after the first time. Changing the business name or the other Settings details and saving updates the account, and the same details are there after a reload or a sign-in on another phone. If the save does not reach the account, Settings says so. No database migration.

### 27 October 2026

- A new quote starts with “What is the job?”. Add from my price list adds saved prices onto that quote. Discard quote throws the quote away, and a draft can be deleted from the list as well.
- The sign-in email’s code can be typed in. The page accepts 6 to 10 digits, which is what Supabase sends (this project sends 8), and it says the email has a button and a code. Opening the link in Edge on Android stays in that tab. The guest banner and the cookie banner are not on the tap-to-sign-in page.
- Saved prices reach the quote. Build the quote uses a matching price from My price list, and the day rate or hourly rate from Settings. A matching line says “From your price list”. On the quote, Add from my price list adds a saved price as a line. Price and quantity boxes can be cleared, so a 0 does not stick to the next number you type.

### 26 October 2026

- Usage counts can reach PostHog again. The privacy check was removing PostHog’s own project key, so every event was dropped. Job notes, names, emails, phones, and other secrets are still removed.
- The try-it page counts Build tapped, a quote shown, and a failed build (empty notes, the daily limit, or an error), as well as the page open and the sign-up tap. Nothing is counted before Accept, and the job notes are not sent.
- On a phone, a signed-out visitor no longer sees the Dashboard, Quotes, Invoices, Customers, Pricing, and Settings bar on the public pages. Signed-in people still do. The try-it page leads with the example buttons and the job notes. The cookie banner is a shorter row, with Accept and Decline still side by side.
- A signed-in tradesperson can keep a price list in Settings: name, unit (each, per metre, per m², per hour, and similar), and a price in pounds. New quotes use those prices, and prices already typed on a quote, from the existing `price_memory` table. The AI is asked to fill in the quantities. The try-it page does not save or send a price list. No database migration.

### 23 October 2026

- The van demo narration is the finished set of five clips, all in one voice. Together they last about 32 seconds. Each step moves on when its clip ends.

### 22 October 2026

- Visitors can try a quote with no account. The home page links to `/try`. A guest gets Standard, Better, and Premium and a customer-page preview under “Your Business Name”. Nothing is saved or sent. Five builds a day are allowed from one network address, using the existing Supabase rate limit. After sign-up, the quote is waiting in the builder. No database migration.
- The home page and `/walkthrough` show a short van demo with recorded narration. It describes speaking the job, checking a priced quote, sending a WhatsApp link, the customer typing their name, and making an invoice. The home page says this takes a couple of minutes. The “quotes stay in this browser” banner is not shown on the demo page.

### 21 October 2026

- Invoices from a sent or accepted quote, private quote templates, and a permanent redirect from the old TradeMate domain.
- Clearer home page, phone quote editor, and customer quote. Options are named Standard, Better, and Premium on the customer page.
- Gemini replies are checked before use. Rate limits are stored in Supabase. One quote view per phone per day.
- Quote drafts survive a refresh. The AI hourly cap is enforced. Print layout handles long quotes. Accepted quotes no longer invent bank details.
- Sentry error reports and PostHog usage counts, behind the cookie banner.
- If the AI limit check itself errors, the quote is still allowed. Each new quote gets its own reference.
- Optional local Reddit and X helpers, including a public RSS watch that needs no API key.

### 20 October 2026

- A real business name is required before a quote is sent. Privacy and terms match the beta. Email sign-in links open `/auth/confirm` and are used only when the person taps.
- Customer accept and decline errors show inside the sign box.
- Customer links open again. Save and WhatsApp send the lines on the screen. The quote editor fits a narrow phone.
- Each quote can have its own WhatsApp preview picture.
- View counts, a three-day WhatsApp reminder, remembered prices, and Standard / Better / Premium options.
- The shared Gemini model setting, with a rough-estimate fallback when Google fails.

### 19 October 2026

- Home page leads with talking or typing a quote, a founding-member offer, and WhatsApp sharing.
- The rough estimator covers a wider set of UK trades.

### 18 October 2026

- Free public beta under the name Chuffed Quotes. The app starts empty. AI quoting is signed-in only. Card payments switched off. Pages fit a phone.
- Privacy and terms name Michael Boylen and the contact email.
- Voice notes, site photos on a quote, remembered prices, and a customer profile with quotes, jobs, and invoices.
- A live end-to-end check script for the production site.

### 16–17 October 2026

- First usable product: customers, quote builder, voice dictation, five templates, margin calculator, public acceptance page, and dashboard totals.
- Supabase sign-in and cloud sync, Gemini quote generation, and a business profile.
- PWA home-screen install, logo upload, printable site flyer, and job-site photos.
- TradeMate name and `tradematequotes.co.uk` (later redirected).
- Early Stripe subscription and deposit screens. Those payments are switched off for the beta.

### 13 October 2026

- Repository created and the Next.js app added.

## Roadmap

Known follow-ups, in the order they matter:

- **Leaked-password protection.** Supabase Auth has this switched off (checked 22 October 2026). The login page still offers email-and-password sign-up. Turn the check on in the Supabase dashboard under Authentication → Password security. [Supabase’s guide](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) describes the setting. No app code change is required.
- **Sentry source maps.** Upload is already coded, and it stays off until `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` are set on Vercel. Do not commit the token.
- **Hydration warning on `/quotes`.** The quote summary prints today’s date with `new Date()` while the page is rendering (`builderbot-app/app/quotes/QuotesClient.tsx`). That can make the server HTML and the browser disagree. React reports that mismatch as warning #418.
- **Option names.** The quote builder button still says “Good, Better, Best”. The prices it creates, the customer page, and the home page say Standard, Better, and Premium. The button should use the same three words.
- **Card payments.** Stripe routes and plan copy exist. Deposits and paid plans stay off until the beta terms say otherwise.
- **Job board.** Jobs are stored and listed on the customer page. There is no Lead → Paid board yet.
- **Quote numbers on the paperwork.** Stored ids are unique across accounts. A short per-account number (the first quote for that tradesperson, the second, and so on) is still to do.
- **Follow-ups.** The app can open a WhatsApp reminder after three days. It does not send that message by itself.

Longer-term notes (supplier price lookups, a native app, tax summaries) are in [ROADMAP.md](ROADMAP.md) and [AGENTS.md](AGENTS.md). Some older lines in those files still describe card payments as live. The beta behaviour above is the one to trust.

## Keeping this file up to date

Any change that alters what the product does, how to run it, or what is still to do should update this file’s Progress section and [CHANGELOG.md](CHANGELOG.md) in the same pull request. Coding agents are told to do that in [AGENTS.md](AGENTS.md), [GEMINI.md](GEMINI.md), and `.agents/rules/keep-docs-updated.md`. Nothing in the repository commits to `main` by itself.

## Licence and contact

There is no licence file in this repository. All rights reserved. Ask before you copy or reuse the code.

Chuffed Quotes is run by Michael Boylen, a sole trader in the United Kingdom.

Email: [hello@chuffedquotes.co.uk](mailto:hello@chuffedquotes.co.uk)
