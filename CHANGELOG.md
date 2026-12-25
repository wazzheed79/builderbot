# Changelog

All notable changes to Chuffed Quotes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Dates are the dates on the git commits. The app is not released under version numbers yet, so each entry is a date.

The short version of this list is the Progress section of [README.md](README.md). Update both files in the same pull request when behaviour changes.

## [Unreleased]

### Added

- Quotes have an optional “This price assumes” box (for example, joists sound and any rot priced separately) and a “Not included” box, with one-tap starter lines. Both show on the customer's quote and printout next to the price, and the accept tick mentions them. Apply `builderbot-app/supabase/migrations/20261222120000_quote_included_and_assumptions.sql` in the Supabase SQL editor; until then the two notes stay on the trade's phone.
- A quote with no written scope now shows “What's included” on the customer's page, built from the job lines, so a quick quote from the van still says what the price covers.
- An overdue invoice shows “Send a polite reminder?” with Remind on WhatsApp and Remind by text, and the dashboard lists invoices waiting to be paid. The message is friendly, includes the invoice link, and after two weeks also asks when they expect to pay. Nothing is sent by itself.

- Your chosen day rate, hourly rate, material markup, and call-out fee are saved to your account as well as the phone, so a second phone prices quotes the same way. After sign-in the newer choice wins. Apply `builderbot-app/supabase/migrations/20261221120000_profile_rates_and_review_link.sql` in the Supabase SQL editor; until then rates stay on the phone as before.
- An invoice whose number another phone already used for the same account now takes the next free number when it saves, instead of failing to save to the account. The phone's copy is updated to match.
- After an invoice is marked paid, “Paid. Ask for a review?” opens WhatsApp or text messages with a short thank-you and your review link. Add the link (Google, Checkatrade, Trustpilot) in Settings. Nothing is sent by itself. The review link needs the same migration to save to the account.
- The “Created with Chuffed Quotes” badge on customer quotes and invoices now says “Trades: try it free” and opens /try with `utm_source=customer_quote` or `customer_invoice`, so visits from customers' links can be counted.

- Before the first quote is priced, the quote builder asks you to confirm your hourly rate. The figure already in this browser is shown so you can keep it or change it. The day-rate calculator stays a way to work a rate out; its example is not filled in as your rate. After you confirm, later quotes use that rate until you change it in Settings or the calculator. No database migration.
- Expand to professional scope keeps your original notes in a row under the box, so you can check the rewrite against what you typed. No database migration.
- An empty quote builder says the draft is kept in this browser and to use Recover if you leave and come back. No database migration.

### Changed

- Standard, Better, and Premium are written for the job on the quote, with a price on every upgrade. In the quote builder, Good, Better, Best asks the AI (new route `/api/quote/tiers`) for 2 to 4 upgrades for Better and 2 to 4 more for Premium, each with a priced line for the extra cost over the tier below. Better is Standard plus its upgrade lines; Premium is Better plus its own. The customer page, printout, builder, and try-it preview show each upgrade with what it adds (“+£85”, with VAT when VAT is charged), so the prices add up. Extra time is priced at the trade's own labour rate. Upgrades that do not fit the job are dropped (downlights on a switch job, shower work on a kitchen splashback, paint on a job with no painting), as are padding, vague upgrades, registrations, and any upgrade costing more than the whole job. The try-it page asks for the same priced upgrades. If the AI is unavailable, or the trade is signed out, the older lists and the 15% / 30% extra are used, and quotes saved before this change show as they did. Editing a Standard line keeps the upgrades. No database migration.

- Better and Premium still add 15% and 30%, with the same £25 and £45 floors, but only on materials and services. Labour stays the same on every tier when the hours do not change. A one-switch job no longer uses the downlight and socket list. A job that replaces radiators and paints a room lists both kinds of work. No database migration.

### Fixed

- The labour line no longer says the days twice, as in “(2 days for 1 painter) (2 days counted as 16 hours)”. Better and Premium points speak to the customer: “We supply …” instead of “Tradesperson to supply …”. No database migration.
- “Recover it?” only shows when something was typed. Starting a quote from a customer's page and leaving, or adding a line and not touching it, no longer brings it up.
- Dashboard: “Demo Customer” and the built-in examples are left out of the totals unless there is nothing else. The win rate counts declined, expired, and unanswered quotes past their valid-until date. Invoices due counts sent invoices only, not drafts. Dates read 25 Dec 2026.
- Customers: each quote counts towards one customer. A quote with no working link to a customer is matched by email, mobile, or name, and the won value is the price the customer accepted. “1 quote” is no longer “1 quotes”.
- Premium no longer charges for a second upgrade of something Better already upgraded, such as two wall paints. Part tubs, tins, packs, and rolls in an AI quote are rounded up to whole ones. “Instead of standard …” is only said when a Standard line really is that.
- Bank details saved in Settings are added to unpaid invoices that have none. An invoice that already has an account number, or is paid, is not changed. Line breaks in invoice notes are kept.
- The Invoices page shows a pound sign, a line saying how much is overdue, how many days late each invoice is, and the reminder buttons.
- Signed in, the quote builder no longer says photos stay on this phone, and the day rate calculator opens on the saved rate, with no sign-up link.
- The message after writing Better and Premium shows at the foot of the screen, clear of the Quote Summary.
- A stored sign-in with no refresh token is cleared on load instead of causing an error on every page. An expired sign-in that can still be renewed is left alone.
- Wording: the price toggle says “Standard, Better, Premium”, the try-it page only says “Using your rates” for a rate the person chose and has a footer with a home link, and the Settings Reset button says “Clear business details” and lists what goes. No database migration for any of these.
- American spellings in an AI quote, such as “aluminum”, “color”, and “gray”, are changed to British ones before anyone sees them. This covers the title, scope, lines, and Better and Premium points. Quotes already saved are not changed. No database migration.
- Labour says the same hours it bills. “2 days for 2 of us” reads “2 people × 2 days × 8 hours = 32 hours” on the labour line and above the breakdown, instead of “2 days counted as 16 hours” (Indie Hackers feedback from @adhikyrsh, 24 Dec). The sum is only stated when it matches the hours on the quote. If it does not match, the quote builder warns the trade and the customer sees no sum. The customer no longer sees “Check the hours and the rate”, which was meant for the trade. No database migration.
- The rough estimate bills everyone named in the notes. It billed 16 hours for two people over two days, so labour came out at half. When a rough estimate has two labour lines, they now share the hours in the notes instead of each billing all of them.
- The scope follows the price the customer picks. Better and Premium lead with what they change (“Composite boards instead of treated timber boards”) above the Standard scope, and say which wording applies. This shows on the customer quote, printout, accepted quote, try-it preview, and the notes of an invoice made from the quote. It is read from the priced lines, so quotes already sent show it too. No database migration.
- Refreshing the try-it page, or signing up from it, no longer changes the Better and Premium prices. The priced upgrades were not saved with the preview, so they went back to the flat 15% and 30%.

- The hourly or day rate you confirm (or set in Settings or the calculator) now prices the labour on a new quote, even when your price list has a general labour line. Before, a saved “Labour £40/hr” row beat a confirmed £45/hr and the line said “From your price list” (TestMyBuild, 21 Dec). A labour price named for a job, such as “Consumer unit change”, still comes from the price list. No database migration.
- The same job notes give the same quote more reliably: Gemini is asked with a fixed seed, after the same switch job came back as 1 hour one time and half an hour the next (TestMyBuild, 21 Dec). Google describes a seed as best effort.
- Radiator wording on Standard, Better, and Premium says “radiators” when more than one radiator is quoted, and Standard mentions a system flush when one is on the quote (TestMyBuild, 19 Dec).
- The van demo and /walkthrough use the site's warm dark brown and stone greys instead of blue-grey (TestMyBuild, 16 Dec).

- Better and Premium now list only extras. A radiator quote that already prices TRVs and inhibitor no longer says Better adds those same items. No database migration.
- Save and Issue keeps the quote as a draft. It is marked Sent only after WhatsApp, text, or email actually shares it. Opening the customer link to check it does not mark it Sent. No database migration.
- Share buttons become usable again after Save and Issue, without a page reload. An online save that hangs now times out with a plain error. No database migration.
- Send by email no longer opens a blank tab. If this device has no email app, the quote stays a draft and the page says to copy the customer link. No database migration.
- After the sign-in email is sent, the code box is on the page straight away. The Edge tap-to-sign-in page is unchanged. No database migration.
- The "Sign in before you share" note is hidden once you are signed in. No database migration.
- If the notes say "1 day labour", the quote says that this was counted as 8 hours, and shows the hourly rate, so the hours and the rate can be checked. No database migration.
- A 1-tap example on the home page builds the quote straight away. It opens the try-it page and starts writing the quote, instead of filling the notes and asking for two more taps. Typing a job and tapping Build this quote does the same. The notes box and that button sit together under the examples, so the button is on the first screen. Signed-in people still open the quote builder with those notes. No database migration.
- The usage-counts bar on the home page is a slim strip along the bottom, so it no longer covers the try box on a phone or a desktop. Decline and Accept are unchanged. On every other page it stays a strip at the top. No database migration.
- Signed-out visitors on a wide screen no longer see Dashboard, Quotes, Invoices, Customers, or Settings in the header. They see Pricing, Day rate, Sign In, and Try. Signed-in people still see the full account menu. No database migration.

### Changed

- An expired quote no longer offers Send a reminder, so you are not prompted to chase a dead job. It uses the quote's own valid-for days, or the Settings default for an older quote.
- An open quote can be closed as lost in one tap. Next to Send a reminder there is They said no, and on the quote itself it is there as soon as the quote is sent. It asks once ("Close this quote as lost? No more reminders.") and then marks the quote Declined with the note "Marked as lost by the trade", so it leaves the pending total and the reminders. If the customer opens the link later, they see it as declined. No database migration.
- Only the business name is needed before a quote can be saved or sent. Your name, address, phone number, and email in Settings are now optional (they were all required, so Settings would not save without them). Where a quote is blocked for a missing name, there is now a box to type the business name right there and a Save name button, instead of a trip to Settings. Blank contact details are left off the customer quote and invoice. No database migration.

### Fixed

- On the try-it page, the usage counts bar no longer covers the sign-up bar at the foot of the screen. The bar is only at the foot of the screen on the home page; on every other page it is a strip at the top again, so it never covers the try-it sign-up bar or the phone tab bar.
- After a try-out quote it is now plain that signing up is how you send it. The sign-up buttons say "Sign up free to send this quote". Under the preview's greyed-out Accept ("Your customer taps Accept here") a line says it is a preview and links to Sign up free to send it. Found in an owner test on the Vercel preview. No database migration.

### Fixed

- Tapping Stop while talking no longer throws away the words still shown in grey. On the home page, the try-it page, and the quote builder, those words are now added to the notes when you stop, and nothing is added twice. The try-it page no longer keeps saying "Listening" after Stop. Found in a TestMyBuild phone test. No database migration.
- The home page sample quote no longer shows an empty panel. The rough notes are readable from the first moment and the finished quote is on screen for most of each loop.

### Changed

- The try-it page's small print under Build my quote is one short paragraph: example prices until you save your own, and a link to work out your day rate. The daily-limit message still shows if the limit is reached.

### Changed

- The home page's first screen is much shorter, after a TestMyBuild tester found too much before they could do anything. On a phone it now shows the headline "Quote from the van in a couple of minutes.", one line ("Say the job, check the prices, send it on WhatsApp."), and one button, "Try a quote now. No sign-up." The van demo and Create a free account are text links under it. The 12-months-free offer is one small line that links to the pricing section, which keeps the full sentence. The hero checklist is gone, because the same points are in What you get and the questions. The talk-or-type box now sits straight under the button. The optional usage counts (PostHog) choice is a bar at the foot of the screen instead of a strip above the page, so it no longer pushes the page down. Accept and Decline are unchanged, and nothing is counted until Accept. No database migration.

### Added

- Email typo check: the customer email on a quote, the customer list, Settings, and the sign-in page now spot common slips after the @ (gamil.com, gmial.com, hotmial.co.uk, gmail.con, outlok.com) and show “Did you mean jane@gmail.com?” with a Use this button. Send by email stops and points at the box while a slip is showing, so a quote is not sent to a misspelt address. Only well-known mail providers are suggested; a firm's own domain is never changed. Helper `lib/email-typo.mjs`. No database migration.

- Continue with Google on the sign-in and create-account views, behind a switch. It only shows when `NEXT_PUBLIC_GOOGLE_SIGNIN` is `on`, so nothing changes until Google is set up in Supabase. Google uses the code (PKCE) flow on its own short-lived client. The app's own client stays on the implicit flow that email links rely on. Google returns to `/auth/callback?provider=google` on the same site (production or preview) and carries `?next=`, so a try-out quote waiting in this browser opens in the quote builder after sign-in. If Google is cancelled or fails, `/login` shows a plain message under the button. Facebook, Instagram, TikTok, and other in-app browsers show a note to open the page in Chrome or Safari, because Google refuses sign-in there. Creating an email account for an address that already has an account now says so next to the email box. The privacy notice says Google shares your name and email if you choose Google. No database migration.

- Accepted quotes are locked. When a customer accepts, the app keeps a frozen copy of the lines, prices, VAT, deposit, the option they picked (Standard, Better, or Premium), the name they typed, and the date and time. The quote cannot be edited after that. To change it, the tradesperson creates a new version, and the customer has to accept that version. Both sides see “Accepted by <name> on <date>, version <N>”. The tradesperson can open earlier versions. An accepted quote from before this change counts as version 1. On the accept step, the customer also sees that they have 14 days to cancel, and can tick “I'd like work to start within the 14-day cancellation period. I understand I'll pay for any work done or materials ordered if I cancel.” That tick is stored with the acceptance and shown to the tradesperson. Settings shows the same short wording. It is not legal advice. Prices and deposits are unchanged. Migration (apply it yourself in the Supabase SQL editor only after you have said yes; this change does not touch the live database): `builderbot-app/supabase/migrations/20261214120000_quote_acceptance_versions.sql`. Until it runs, the quote is still locked on this phone, and a new version cannot be saved online, so the customer still sees the accepted quote.
- Customer mobile and email on the quote. Under Client Name there are now Customer mobile and Customer email boxes. When you save or send, the customer is saved to Customers for you with that name, mobile, email, and address, and the quote is linked to them. If a customer with the same name is already saved, the quote links to them and only fills in details they were missing, unless the mobile is clearly different, in which case a new customer is made. If you picked a customer and type a new mobile or email, their record is updated. Send on WhatsApp or by text then goes straight to that number. PostHog counts `customer_created_from_quote`, only after Accept. No database migration.
- Send a quote by text message. The quote editor has Send by text under Share on WhatsApp. It saves the quote online and opens the phone's text messages to the customer's number with the same short message and link. On a phone, the Send button in the bar at the bottom of the screen is there from the start, before the first save, and offers WhatsApp or Text message, so a quote can go out mid-call without scrolling. No database migration.
- Forgot password. The Password tab on the sign-in page has a Forgot password? link. It emails a link that opens `/reset-password`, where the person types a new password twice. A signed-out visit to that page offers a new email. No database migration. In Supabase, Authentication → Emails → Reset Password, point the button at `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` so the link is used only when the person taps it. The default template also works, through `/auth/callback`.
- A quote can say what the deposit pays for, and list stage payments. On the quote, Deposit covers is a short line (for example “Materials and first-week labour”), filled in from Settings when you start a new quote. Stage payments are optional: a name (for example “First fix”), a percentage of the total, and when it is due (for example “When first fix is complete”). The quote shows the pounds for the price on screen. Deposit and stage percentages cannot add up to more than 100%. Whatever is left is the balance due on completion. The customer quote, the printout, the acceptance box, and the accepted banner show the deposit, what it covers, each stage, and the balance. With no stage payments, the quote still says a deposit is required on acceptance and the rest is due on completion. Standard, Better, and Premium keep the same percentages and the pounds follow the price that is chosen. Accept stays the green button. Migration (apply it yourself in the Supabase SQL editor only after you have said yes; this change does not touch the live database): `builderbot-app/supabase/migrations/20261202120000_quote_payment_schedule.sql`. Until it runs, the wording stays on this phone. Save the quote again after the SQL has run so the customer link includes it. Existing quotes are not rewritten.

- Undo paid on an invoice. A paid invoice shows Undo paid (mark as not paid). After a yes, it goes back to Sent with the full amount owed, and it can be edited and sent again. PostHog counts `invoice_marked_unpaid`, only after Accept. No database migration.

- Rebooking reminders for repeat work, like a boiler service or a gutter clean. On a paid invoice, or on a job marked Completed or Invoiced on the customer's page, tap 6 months, 1 year, or 2 years. A paid invoice with no job yet records one for you. A month before the date, the dashboard shows the customer under Due for a rebook, with Message on WhatsApp (a ready message with their first name, your business name, and the job), Booked (sets the next reminder one interval on), and Stop reminding. Nothing is sent to the customer by itself. PostHog counts `rebook_reminder_set` (with the months), `rebook_reminder_cleared`, `rebook_message_opened`, and `rebook_marked_done`, only after Accept. Migration (apply it yourself in the Supabase SQL editor; this change does not touch the live database): `builderbot-app/supabase/migrations/20261126120000_job_rebook_reminders.sql`. Until it runs, jobs still save, but the reminder stays on that phone and can be lost when the phone reloads from the cloud.
- Customer paperwork separates materials and labour. On the customer quote, the try-it preview, the printout, the WhatsApp card, and the invoice, a Materials total and a Labour total sit above Subtotal, VAT, and Total. A Services/Other total is shown only when a line of that kind has a price. A row that comes to £0 is left off. Prices stay excluding VAT. VAT registered quotes still show Subtotal (ex VAT), VAT (20%), and Total inc VAT. Quotes that are not VAT registered still say “Not VAT registered - no VAT charged”. Standard, Better, and Premium keep the same prices: the extra on Better and Premium is still 15% and 30% of the net, and the three totals still add up to that price. An older quote with no line type still shows its price under Materials. No database migration.
- An optional call-out fee in Settings, next to the day rate. It is saved on this phone straight away, the same way as the day rate. Leave it at 0 if you do not charge one. It is not added to a quote on its own. On a quote or an invoice, tap Add call-out fee and it goes on as a labour line. The same tap is in Add from my price list. No database migration.
- Quotes now say when materials were priced and how long the prices hold: "Materials priced on 5 Nov 2026. Prices valid for 30 days." It uses the date the quote was made and the validity days in Settings, and sits under Payment & Deposit Terms on the customer quote and its printout. No database migration.
- Download CSV for Xero, on the Invoices page. One row per invoice line, in Xero's invoice import layout, with dates as DD/MM/YYYY, prices excluding VAT, the tax type "20% (VAT on Income)" or "No VAT", and account code 200. Cells that start with =, +, - or @ are neutralised so a spreadsheet cannot run them as a formula. A deposit already paid is not part of the file. Xero shows the full invoice and you record the deposit in Xero. QuickBooks is not included yet. No database migration.
- VAT on quotes and invoices. In Settings, VAT registered is off until you turn it on. You can add a VAT number (9 digits, with or without GB). When you are registered, a quote and an invoice show Subtotal (ex VAT), VAT (20%), and Total inc VAT, and the VAT number if you entered one. Prices you type, and AI prices, are excluding VAT. Standard, Better, and Premium stay 15% and 30% of that net price, and VAT is added after. When you are not registered, the paperwork shows the total and “Not VAT registered - no VAT charged”. An older quote with no VAT flag is treated as not registered. Migration (optional, apply it yourself in the Supabase SQL editor; this change does not touch the live database): `builderbot-app/supabase/migrations/20261105143000_vat_default_not_registered.sql`. It only changes the default for a new row that forgets to say. The app works if you do not run it. Existing quotes are not rewritten.
- A typed acceptance record for a customer who accepts a quote. It stores the name they typed, the time, the network address, the exact total, and the option they chose. The row cannot be updated or deleted. Migration (apply it yourself in the Supabase SQL editor; this change does not touch the live database): `builderbot-app/supabase/migrations/20261030120000_typed_acceptance_record.sql`. Until that SQL is applied, accepting a quote still saves the name on the quote as before.
- Try-it counts for the steps after the page opens: `demo_build_clicked` (with whether an example button was used), `demo_quote_generated` when the quote is shown, and `demo_build_failed` with a reason of `empty_input`, `daily_limit`, or `ai_error`. `demo_started` still means the try-it page was opened, and `demo_signup_clicked` still means sign-up was tapped. These fire only after Accept. The job notes are not sent.
- **My price list**, at `/settings/prices`, for a signed-in tradesperson. They can add, edit, and delete their own items (name, unit such as each, per metre, per m², or per hour, and a price in pounds) before they type them on a quote. The list uses the existing `price_memory` table, so prices already remembered from a quote show there too, and row security still limits each row to its owner. New quotes send those prices to the AI and then apply them to matching lines. The AI is asked to fill in the quantities. Day rate, hourly rate, and material markup stay on the Settings page. The try-it page does not save or send a price list. No database migration.
- A short van demo on the home page and at `/walkthrough`. It plays five recorded clips in `builderbot-app/public/audio/walkthrough/` (`step-1.mp3` to `step-5.mp3`), all in the same voice. Together they last about 32 seconds (about 6.9, 8.8, 5.5, 5.2, and 5.4 seconds). Sound starts when you tap, moves on when each clip ends, and stops after the last step. Closing the popup stops the sound. If the sound is muted or cannot play, each step still waits for that clip’s length, so the words are not cut off.
- A root README, this changelog, and standing instructions so later changes update both. Google Antigravity reads `GEMINI.md` and `.agents/rules/keep-docs-updated.md` as well as `AGENTS.md`.
- A try-it page at `/try` for visitors with no account. They can type job notes or tap a decorating, plumbing, or electrics example, then see an itemised quote with Standard, Better, and Premium and a preview of the customer page. The preview uses the placeholder business name “Your Business Name” and never shows bank details. The quote is not saved, emailed, or given a public link. Guests are limited to five builds a day from one network address, through the existing Supabase rate limit. If that check fails, the same daily cap is applied in this server’s memory. Notes are capped at 800 characters and the AI reply uses the same checks as a signed-in quote. After they create an account, the quote is waiting in the quote builder. The signed-in quote route is unchanged. No database migration.
- PostHog events `demo_started`, `demo_quote_generated`, and `demo_signup_clicked`, only after the visitor accepts the cookie banner. Job notes are not sent.

### Changed

- The customer quote, its printout, and the accept box say “Pay £204.00 to book (20% of total incl. VAT)” when VAT is charged, or “Pay £204.00 to book (20% of total)” when it is not. On the quote editor the row next to Charge 20% VAT is labelled “To book the job”, and it says the percent is of the total, not the VAT rate. The pounds are unchanged. No database migration.
- When a quote or invoice does not charge VAT, the customer sees one total and “No VAT charged (not VAT registered)”. Those pages do not say “excluding VAT” or “ex VAT”. A VAT registered quote still shows Subtotal (ex VAT), VAT (20%), Total inc VAT, and “Prices are excluding VAT.” If the business is registered but this document does not charge VAT, it says “No VAT charged.” and does not say they are unregistered. No database migration.
- The main home page button says “Try free, sign up to send”. The Demo Mode link in the top menu is removed. The try-it page at `/try` is unchanged.
- The public price is one sentence: “The first 100 users get 12 months free, even after beta ends. After that it's £9.99/month or £99/year.” It replaces “free while it’s in beta” and “the first 100 keep it free for 12 months” on the site. Card payments stay switched off.

- On a phone, the customer quote shows the job and the total at the top of the paperwork, in large type, with how many days the price is valid. The lines stay underneath, and the total at the bottom of the quote is still there. When the quote offers Standard, Better, and Premium, that top price is the one already chosen, or “from” the lowest price until one is chosen. Accept stays the green button. Share on WhatsApp, Print / Save PDF, Ask Question / Request Changes, and Decline are outline buttons and still do the same thing. The typed-name acceptance box is unchanged. No database migration.

- Send invoice now sends. On an invoice, Send invoice on WhatsApp opens WhatsApp with the invoice link and the amount owed, and marks a draft as sent. Before, Send invoice only changed the status on the phone and nothing reached the customer. The separate Share on WhatsApp button is gone. Once sent, the button says Send again on WhatsApp. PostHog counts `invoice_sent_whatsapp`, only after Accept.
- Mark as paid asks "Has the customer paid this invoice in full?" first, and sits on its own below the send and share buttons, so it is harder to tap by mistake.
- The customer quote's last progress step says "4. Start date". Once accepted, it says the trade will be in touch, instead of "Scheduled, start date agreed" when no date had been set.

- AI quotes are quicker and fall back less often. A one-price quote no longer asks Gemini for the Standard, Better, and Premium bullets, and the scope of works is asked for in 2 to 4 sentences instead of a detailed one. Both made Gemini run past its deadline (`AI quote fallback: generate http_504` in Sentry), so the trade got the rough estimate. When Good, Better, Best is chosen before Build the quote, the bullets are still asked for. If it is switched on after a one-price build, the trade list is used for the bullets, as on a rough quote. Gemini now gets 55 seconds instead of 30 before the rough estimate is used, and the generate, expand, and try-it routes can run for 90 seconds. No database migration.
- The day rate calculator is now a main tab, named Day rate, in the top menu and the phone tab bar, where Pricing used to be. Pricing stays linked from the home page, the footer, and Settings. The dashboard has one short day rate card, and the quote builder's margin calculator links to it. Signed-out phones see a labelled Day rate button in the header. The dashboard wording is plainer, its figures sit two across on a phone, and the sign-in reminder banner is shorter on a phone. No database migration.
- Better and Premium list only a real difference from the price below. A point that describes ordinary work, such as dust sheets, masking, a clean-up, or something “included as standard”, is left off those two prices. It can still appear on Standard. If too few real differences remain, the trade’s own list is used. The prices are unchanged. No database migration.
- Standard, Better, and Premium say what is different. On the customer’s quote and on the try-it preview, each price has short plain points: what Standard includes, and what changes on Better and Premium (the material, extra preparation or coats, the finish, or an extra item). The AI reply is asked for those points and they are checked before use. A rough quote uses a written list for that trade, including decorating when the customer is supplying the paint. The extra amounts stay 15% and 30% of the net price (£25 and £45 minimums unchanged). A quote that was saved without these points still shows its prices and its old lines. No database migration.
- Customer acceptance is described as a typed acceptance. The quote page, privacy notice, terms, flyer, and activity text no longer call it a legal signature or a legal name. The recorded van-demo line still says the customer types their name to sign, because that sentence is the audio clip.
- On a phone, the try-it page shows a one-line introduction, the example buttons, and the job notes on the first screen. The longer explanation, including “Set your day rate and prices once, and every quote uses them…” and the note that the preview uses example prices, sits below the build button.
- The cookie banner is one shorter row on a phone. Accept and Decline stay side by side, and both are still at least 44 pixels tall.
- The home page and the try-it page say that a saved day rate and price list are used on later quotes, and that the AI fills in the quantities and the paperwork. The try-it page also says that this preview uses example prices and does not save a price list.
- The home page headline says a quote from the van takes a couple of minutes.
- The demo words match what the app does. The customer types their name to accept. Prices on the demo are an example, not a live merchant price list. The demo no longer says the notes were transcribed on the device, that a signature is IP verified, that you are notified at once, or that both people are sent a contract. It does not say that UK trades already use this flow.
- Sample bank details on the demo are sort code 00-00-00 and account 12345678, labelled as sample. The demo says the names and prices are not a real business.
- The fuse-board example and the consumer-unit template say EIC (the certificate for new electrical work) instead of EICR.
- Buttons on the demo, including close, mute, play, previous, next, Try free, and Back to Chuffed Quotes, are at least 44 pixels tall. The popup is labelled for screen readers, moves focus to Close, puts focus back when it closes, and stops the page behind it from scrolling. Animations stay still when the device asks for less motion.
- Next.js is pinned to 16.4.2. The config no longer repeats `experimental.agentUpgrade: "security"`, which Next.js 16.4.2 already uses when the line is left out.

### Fixed

- Google sign-in: closing Google's window with its X (in the installed app on a phone) no longer leaves the button stuck on “Opening Google…”. When the sign-in page shows again, the button is freed and says the sign-in was cancelled. Going Back from Google's page is handled the same way, and the button frees itself after 20 seconds as a last resort.

- The home page has a “What it looks like on a phone” section with three real screenshots of the app (the quote builder, the customer's quote, and choosing Standard, Better, or Premium) in phone frames, using a sample business and customer that are labelled as not real. They swipe sideways on a phone and sit in a row on a computer.

- Home page polish. One pricing section, after the questions, gives the founding offer in the same words as before, says no VAT is charged (Chuffed Quotes is not VAT registered), lists what you get, and links to Pricing. The offer is no longer repeated in the hero checklist or the footer, and “No card is taken on this site today” is now “No card needed to try.” The example chips use icons instead of emoji and no longer cut their names off. The questions open with a chevron instead of “+”. The From Michael Boylen card has a round monogram, and can show a photo once one is set in `brand.founderPhoto`. On a tablet or computer the sample quote sits in a phone frame. Sections have less empty space on a phone.
- Emoji removed from the app's screens: close buttons use an X icon, and the settings, flyer, walkthrough, and customer pages no longer use emoji.
- The day rate calculator's year example gives dates as a day and month (“paid off by 10 June”), so it does not read as a past date.
- The Pricing page says no VAT is charged.

- Radiator jobs no longer show tap and waste wording. Standard, Better, and Premium on a radiator quote now describe the radiator (draining down, brackets, valves, inhibitor, bleeding). Before, a radiator quote could list radiator lines with “The leak or the slow waste put right” and a new mixer tap underneath. A rough estimate for a “double panel radiator” is no longer priced as a fence. No database migration.
- `/try` on a phone: the Create a free account bar at the foot of the screen hides while the sign-up card is on screen, so the same button is not shown twice, and it no longer covers the end of the quote. A quote kept from a visitor's last try-out is headed “Your last try-out” with a Clear button. While a quote is being written the page shows a placeholder quote and a spinner, or dims the old quote under “Writing your new quote…”. The rough-estimate notice no longer says “Rough estimate.” twice, and the scope no longer ends with two full stops.
- Bars fixed to the foot of a phone screen (`/try` and the day rate calculator) leave room at the end of the page, sit above the tab bar on phones with a home bar, and a field the browser scrolls to stays above the bar.
- Sign-in page: cream background and warm greys like the rest of the site. The heading says “Create your account” when creating an account. An empty or wrong email or password shows a message under that box instead of nothing happening. The demo-mode link sits on its own line.
- Quote builder: Build the quote and Expand to professional scope show a spinner and a “Writing your new quote…” note while the AI works.
- Home page sample quote: the “Ready to send on WhatsApp” line and “They type their name” wrap onto two lines on a narrow phone instead of touching. On phones under 380px wide, the Day rate button in the header shows its icon only so “Chuffed” is not cut off.

- Opening your own customer link no longer lets you accept or decline the quote by mistake. On the phone or browser where you made the quote, or when you are signed in, the link shows the quote as your customer sees it, with a note that only your customer can accept or decline it, and no Accept or Decline buttons. The server also refuses an accept or decline from the signed-in owner of the quote. Your customer's link works as before. No database migration.
- AI quotes no longer give up as a rough estimate when Google is a little slow. With `GEMINI_MODEL` left blank, the app asks for `gemini-3.6-flash`. `gemini-3.5-flash` is deprecated, and Google was already routing it on, while the app still stopped at 20 seconds. That wait was sent to Google as the server deadline, so a slow reply came back as `http_504` and the guest demo used the rough estimate without saying the AI had failed in a way you could see. Generate, expand, and the guest demo now use the minimal thinking level (the lowest Gemini 3.6 Flash accepts) and wait 30 seconds. Those three routes can run for 60 seconds, which stays above that wait. A 404, 429, 503, 504, timeout, or unusable JSON still uses the rough estimate. Sentry titles the warning “AI quote fallback” with the route and the short code, and groups those together, instead of a minified name. No database migration. This does not change environment variables.
- A day or hourly rate set in the calculator or Settings is no longer changed by saving a quote. Before, each saved quote moved it towards the prices on that quote.
- Day rate calculator: the price rise note thanks the customer for their custom, and it is not offered when the new rate is not a rise. If days off use up the whole working year, the page asks you to correct them instead of showing a huge rate. Changing trade keeps costs you typed. The VAT check says materials count towards the £90,000. A rate card picture that fails to download now says so.
- Next.js is 16.4.6 (was 16.4.2), with eslint-config-next to match, and Sentry is 11.14. 16.4.2 had two known Next.js advisories about cached data leaking between pages, and the build printed a security warning. No database migration.
- A customer, job, invoice, or saved template that does not reach the account is no longer dropped quietly. The app tries the online save three times over about ten seconds. If it still fails, a short notice says it is saved on this device but not online yet, and Sentry gets a warning with a short error code (no customer details). No database migration.
- New customers, jobs, and saved templates get a random id (still starting cust-, job-, tpl_) instead of the time in milliseconds. The id is one key across every account, so two tradespeople saving in the same millisecond could clash and the second save would fail. No database migration.
- When Gemini fails or gives a reply the app cannot use, the rough estimate (or the tradesperson's own words) is still shown, and now Sentry gets a warning with a short code such as http_429, so an AI key that has run out of quota is visible. That request no longer counts towards the 30 AI quotes or rewrites an hour. No database migration.
- Rate limits: an IPv6 visitor is counted per /64 block, so one connection cannot rotate addresses to get round the limits. Signed-in users are limited per account on AI quotes and rewrites, not per internet address, so several phones on one mobile network do not share a limit. The try-it page also has a shared daily cap of 500 AI quotes for all visitors (`GUEST_GLOBAL_DAILY_LIMIT` in `lib/guest-demo.mjs`); after that, visitors still get a rough estimate. The customer's IP saved with an acceptance is unchanged. No database migration.
- Dates on new customers, quotes, jobs, invoices, and templates, and the quote expiry date, use the London calendar. Between midnight and 1am in British Summer Time they used to take yesterday's UTC date. The date on the quote summary is filled in after the page loads. No database migration.
- When the AI is unavailable, the rough quote follows the selected trade and the repair words (replace, unblock, repair, fix, and similar) before a room or a material. “Replace 5 tiles” for a roofer is a small roof repair. “Unblock kitchen sink and replace trap” for a plumber is a small plumbing repair, not a kitchen fitting. A short repair that matches nothing else is a small call-out. The try-it page uses the same fallback. No database migration.
- Sitemap addresses are `https://www.chuffedquotes.co.uk`. The bare domain redirects to www, so a sitemap entry on the bare domain would add an extra redirect.
- The pricing introduction is separate sentences: Chuffed Quotes is free during the beta, and you can build a quote in under 2 minutes, with no card and no paid plans. You are not charged for this test version.
- `/pricing` has a canonical link and `og:url`. `/try` and `/walkthrough` have `og:url`. All three use `https://www.chuffedquotes.co.uk`. `/site.webmanifest` serves the same home-screen file as `/manifest.json`. The email sign-in pages stay ordinary browser pages, so Edge on Android is not asked to open the app.
- While you are speaking, unfinished words show in grey inside the notes box on the home page, the try-it page, and the quote. They join the notes when the phone finishes the phrase, including when you had already typed, and they are not added twice.
- On the customer quote, “Tick the box to agree to the terms.” now sits under the terms checkbox. The box and its label stay on the screen. Ticking the box clears that message.
- The job progress steps use a green tick for a finished step, a dark circle for the step you are on, and grey for later steps. Red is only used when the quote is declined or expired.
- Opening a customer link shows “Opening customer link…” while the page loads, instead of a blank white screen. The same words appear on the Customer link button while it is saving.
- Send by email, next to Share on WhatsApp, saves the quote and opens the tradesperson’s own email app with the quote link. It does not send email from this site. If the customer has no email address, the To line is left empty.

- AI rate limits no longer fail open. If `consume_rate_limit` or the hourly AI quota check errors, the same limit is applied in this server’s memory (per network address, and per account for the hourly cap). The first requests in the window still succeed, so a database fault does not turn every quote into a “too many requests” error. A stored “limit reached” answer still stops the call. Guest try-it stays at 5 builds a day.
- AI quote requests are capped at about 1.8 MB. Each photo must be under about 350,000 characters, at most 6 photos, and the file bytes must be a real JPEG, PNG, GIF, or WebP. A photo that only claims to be an image is refused. The quote builder shows the plain-English reason.
- Saving business details a second time now updates the account. The profile row is found by the account (`owner_id`). The first save still creates it. Later saves were treated as a new row, Postgres rejected the duplicate account, and the page still said the save had worked. A failed save now stays on the screen as an error. The day rate, hourly rate, and material markup stay on this phone, as before. No database migration.
- On a new quote, the box for the job is at the top and labelled “What is the job?”. The example in the box is “New boiler fit”. Add from my price list stays on the quote: tick the prices or tap Add, and they become lines. Edit price list is a separate small link. Discard quote throws away the quote you have started, after you confirm, and it is not offered back when you sign in. A draft in Your quotes, on the dashboard, or on a customer can be deleted the same way.
- The sign-in email has a button and a code. Supabase allows 6 to 10 digits, and this project sends 8. The sign-in page said the email had no code and only accepted 6 digits, so the code could not be used. The page now says the email has a button and a code, and “Got a code? Type it here” accepts 6 to 10 digits. Typing the code signs you in.
- Opening that email link in Edge on Android asked the site to open the Edge app. The tap-to-sign-in page was marked as an installable app (`display: standalone` and `mobile-web-app-capable`), so Edge treated the link as a request to leave the tab. That page is now an ordinary browser page, and the home-screen app no longer claims https links, so sign-in stays in the same tab. The “this browser only” banner and the cookie banner are not shown on the tap-to-sign-in page or the signing-in page.
- A saved price list now reaches the quote. Build the quote uses a matching saved price (for example a new boiler on a combi boiler job) and the day rate or hourly rate from Settings, instead of leaving an AI guess in place. Each matching line is labelled “From your price list”, and a labour line that used Settings is labelled “Your rate from Settings”. On the quote, Add from my price list opens the saved prices so one can be tapped on as a line. No database migration.
- Price, quantity, and rate boxes can be cleared while typing. A lone 0 no longer sticks, so typing 50 replaces it instead of turning into 050 or 500. An empty box becomes 0 when you leave it. The phone keypad is still the number keypad.

- PostHog events were dropped before they were sent. The privacy check treated PostHog’s own `token` (the project key) as a secret, and the skip for PostHog’s `$` fields ran only after the `$` had already been removed, so it never matched. The project key and PostHog’s own fields are kept. Names, emails, phones, job notes, passwords, and other token-like fields are still removed. Quote and invoice links in addresses are still shortened.
- Signed-out visitors on the public pages (home, try-it, pricing, sign-in, and the legal pages) no longer see the logged-in bottom tab bar. That bar was covering the job notes, and each tab asked them to sign in. Signed-in people still get the bar. The quote builder and the other signed-in pages are unchanged.
- The “this browser only” banner no longer appears on `/walkthrough`. `/walkthrough` is included in the sitemap.
- The demo page no longer fails lint on an apostrophe in “driver’s seat” or on unused imports.

## [2026-10-21]

### Added

- Invoices from a sent or accepted quote (`INV-0001` onwards for that account), with edit, share, print, and mark-paid. Public invoice links use `get_public_invoice`. Migration: `builderbot-app/supabase/migrations/20261021140000_invoices_templates_public_link.sql`.
- Private saved quote templates.
- A permanent redirect from `tradematequotes.co.uk` and `www.tradematequotes.co.uk` to the same path on `https://www.chuffedquotes.co.uk` (HTTP 308).
- Sentry error reports when `NEXT_PUBLIC_SENTRY_DSN` is set. Personal details are stripped. Trace sample is 10%. Source-map upload runs only when the org, project, and auth token are all set.
- PostHog usage counts after the visitor taps Accept. Counts stay off without a key and host, and they skip customer quote and invoice pages.
- Optional local helpers: `builderbot-app/scripts/reddit-assistant.mjs` and `builderbot-app/scripts/x-assistant.mjs`. The Reddit script can watch a public RSS feed with no API key.

### Changed

- Home page explains the product in one line, three steps, a short feature list, the free-beta offer, and a FAQ.
- The quote editor on a phone keeps large tap targets, a sticky save action, and totals on screen.
- The customer quote and its printout use a clearer letterhead and labelled line prices.
- Choice prices are named Standard, Better, and Premium on the customer page and the home page. The quote-builder button still says “Good, Better, Best” (see Roadmap in the README).

### Fixed

- Gemini line items and scope text are checked before use. A broken reply falls back to the rough estimate. Prices stay inside the existing limits.
- API rate limits are stored in Supabase, so a new server does not reset them. Migration: `builderbot-app/supabase/migrations/20261021110000_rate_limits_and_view_dedupe.sql`.
- Opening the same quote again on the same phone within a day does not add another view.
- A quote in progress is kept in the browser and offered back after a refresh or a closed tab. Signed-in drafts upload when the connection returns.
- AI builds stop after 30 an hour. The quota and rate-limit checks use the service-role client. If that check itself fails, the quote is allowed and the fault is logged. A stored “limit reached” answer still stops the build.
- Printed quotes wrap long lines, split a long list across pages, and format pounds with pence.
- Accepted quotes show bank details only when they were saved. They no longer invent a bank name or sort code.
- New quotes get their own `BB-` reference. An old number that already belongs to another account is given a new reference on save. Existing quotes, customer links, and invoices keep their current ids.

## [2026-10-20]

### Added

- Each customer link can carry its own WhatsApp preview picture. A link that is not a real quote returns a not-found page.
- Quote view counts, a WhatsApp reminder the tradesperson can send after three days, and remembered prices for the next similar line.
- Standard, Better, and Premium on one quote. The customer picks one.
- `/auth/confirm`, so an email sign-in link is used only when the person taps it. A 6-digit code can still be typed in. Password sign-in remains.
- Sign-in mail is described in the privacy notice as coming from Resend at `hello@chuffedquotes.co.uk`. The mail provider is configured in Supabase, not in this repository.

### Fixed

- Quotes cannot be sent until a real business name is saved.
- Privacy and terms describe the live beta. The home-page example matches the sample en-suite quote, and the free-beta offer matches the terms.
- Accept and decline errors show inside the customer sign box.
- Public quote lookup uses `get_public_quote`, which the anon key may call, because row security hides the quotes table from that key.
- Save and WhatsApp send the lines on the screen. The quote editor fits a 360px-wide phone.
- The shared Gemini model id lives in `builderbot-app/lib/gemini.mjs` (this change set the default to `gemini-3.5-flash`; the default is now `gemini-3.6-flash`). A 404, 429, 503, timeout, or unusable JSON falls back to the rough estimate.
- Fallback site URL uses `chuffedquotes.co.uk`.
- `package-lock.json` includes the `qrcode` dependency.

## [2026-10-19]

### Added

- Home page leads with talking or typing a quote, a short notes-to-quote animation, the founding-member offer (first 100 sign-ups, free for 12 months), and a Share on WhatsApp button.
- Wider UK trade coverage in the rough estimator.

### Fixed

- The live end-to-end check accepts the free-beta response that refuses AI quoting for a signed-out visitor.

## [2026-10-18]

### Added

- Product name Chuffed Quotes, set in `builderbot-app/lib/brand.mjs`. A new account starts empty. AI quoting is limited to signed-in users. Card payments are switched off.
- Privacy and terms name Michael Boylen and `hello@chuffedquotes.co.uk`.
- Voice notes and site photos can be sent with an AI quote. Prices the tradesperson edits can be remembered.
- Customer profile page with that customer’s quotes, jobs, and invoices.
- Live production check in `builderbot-app/test/e2e-live-check.mjs`.

### Changed

- Layout stays on the page at phone, tablet, and desktop widths. Pinch-zoom is allowed.

## [2026-10-17]

### Added

- Printable A5 site flyer with a QR code.
- Job-site photo upload with compression in the browser.
- One-tap WhatsApp follow-up message.
- Custom domain `tradematequotes.co.uk` wired through sharing and the flyer. On 21 October 2026 this domain became a redirect to `www.chuffedquotes.co.uk`.

### Changed

- Product name at this point was TradeMate.

## [2026-10-16]

### Added

- Next.js app shell, mobile navigation, landing page, customer directory, quote builder, voice dictation, scope expander, five trade templates, margin calculator, and the public acceptance page (`/q/[id]`).
- Dashboard totals for quotes sent, won value, pending value, and win rate.
- Supabase Auth, cloud sync, row-level security, and the public quote token.
- Server-side Gemini quote generation and scope expansion.
- Business profile: trading name, bank details, logo, and accreditations.
- Customer profile and an activity feed on the dashboard.
- Quote “viewed” status.
- PWA manifest and home-screen icons.
- Early jobs and invoices data, WhatsApp sharing, and a PDF-style print view.
- Stripe subscription and deposit routes. Card collection was later switched off for the free beta (18 October 2026).
- Unit tests and the GitHub Actions workflow **CI** (Lint, Test & Build).
- `AGENTS.md` and `ROADMAP.md`.

### Fixed

- Next.js 16 partial prerendering: dynamic `params` resolved inside `<Suspense>`.
- Production build cleaned of the ESLint errors found at that point.

## [2026-10-13]

### Added

- Repository and the first Next.js application.

