# Chuffed Quotes — Antigravity

This file is always on for Google Antigravity. The same rule is in `AGENTS.md` and in `.agents/rules/keep-docs-updated.md`.

## Docs travel with the change

When a change alters what the product does, how it is set up, or what is still to do, update both of these in the **same commit and the same pull request**:

1. `CHANGELOG.md` — Keep a Changelog style, under today’s date (or `[Unreleased]` until it merges). Use the git date. Do not invent a version number.
2. `README.md` — the **Progress / Changelog** section, in plain English. Move finished items out of **Roadmap**, and add a new known to-do when you find one. Update the setup tables (environment variable **names**, scripts, migrations) when those change.

Write only what the code and git history support. Never paste secret values, real keys, or `.env.local`.

Do not add a GitHub Action, git hook, or bot that commits these files to `main` by itself. Do not add new secrets to keep the docs updated. The owner merges to `main`.

## Product facts that are easy to get wrong

- The product name is Chuffed Quotes. Change it only in `builderbot-app/lib/brand.mjs`.
- The app lives in `builderbot-app/`. Live site: https://www.chuffedquotes.co.uk.
- Card payments are switched off. Leave Stripe keys blank. The public price is: “The first 100 users get 12 months free, even after beta ends. After that it's £9.99/month or £99/year.” Do not write that the product is free for the whole beta, and do not write a different first-100 offer.
- VAT is off unless the tradesperson turns on VAT registered in Settings. Line prices are excluding VAT in the calculation. When VAT is charged, quotes and invoices show Subtotal (ex VAT), VAT (20%), and Total inc VAT, and may say prices are excluding VAT. When no VAT is charged, customer-facing pages show one total and “No VAT charged (not VAT registered)”, and they do not say “excluding VAT”. A missing flag on an older quote means not registered. A quote already saved with VAT on still shows VAT. If the business is registered but this quote does not charge VAT, the line is “No VAT charged.” and does not say they are unregistered. Better and Premium are 15% and 30% of the materials and services, before VAT. Labour stays the same on every tier. Migration `builderbot-app/supabase/migrations/20261105143000_vat_default_not_registered.sql` only changes the database default for a new row. The app works if it has not been applied. Do not apply it yourself. The customer deposit line is “Pay £204.00 to book (20% of total incl. VAT)” when VAT is charged, or “(20% of total)” when it is not. That percent is of the total. It is not the VAT rate.
- Quote choices are Standard, Better, and Premium. The builder button still says “Good, Better, Best”; that mismatch is an open fix, not a second set of names to introduce. Each price can list what is included, or what changes from the price below. Better and Premium list only a real difference. Dust sheets, masking, a clean-up, and “included as standard” stay off those two lists. That list does not invent a price of its own. The extra is 15% and 30% of the materials and services, not of the labour. An older quote with no list still shows the prices.
- AI quoting is signed-in only, 30 builds and 30 scope rewrites an hour, and falls back to a rough estimate when Gemini fails. A guest try-it is 5 builds a day per network address. If the database limit check errors, the same limit is applied in this server’s memory. It does not allow unlimited calls, and it does not refuse every quote.
- A customer accepts a quote by typing their name (a typed acceptance, not a legal signature). The immutable acceptance row needs `builderbot-app/supabase/migrations/20261030120000_typed_acceptance_record.sql` applied by the owner in Supabase. Do not apply that migration yourself.
- An accepted quote is locked. The frozen copy is version 1 for quotes accepted before the lock existed. A change is a new version, and the customer has to accept it again. The accept step includes a short 14-day cancellation note and an optional early-start tick. That is not legal advice. Migration `builderbot-app/supabase/migrations/20261214120000_quote_acceptance_versions.sql` is file-only until the owner applies it in the Supabase SQL editor. Do not apply it yourself.
