-- Rates on the account, and a Google review link.
-- Safe to run more than once. The app keeps working before this is applied:
-- rates stay on the phone and the review link is saved on the phone only.

alter table public.profiles add column if not exists labor_day_rate numeric;
alter table public.profiles add column if not exists labor_hourly_rate numeric;
alter table public.profiles add column if not exists preferred_markup_percent numeric;
alter table public.profiles add column if not exists call_out_fee numeric default 0;
alter table public.profiles add column if not exists rates_set_by_hand boolean not null default false;
alter table public.profiles add column if not exists rates_updated_at timestamptz;
alter table public.profiles add column if not exists google_review_url text;

-- Keep values sensible. A bad value from an old phone cannot break pricing.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_rates_sane') then
    alter table public.profiles add constraint profiles_rates_sane check (
      (labor_day_rate is null or (labor_day_rate > 0 and labor_day_rate <= 5000))
      and (labor_hourly_rate is null or (labor_hourly_rate > 0 and labor_hourly_rate <= 500))
      and (preferred_markup_percent is null or (preferred_markup_percent >= 0 and preferred_markup_percent <= 100))
      and (call_out_fee is null or (call_out_fee >= 0 and call_out_fee <= 1000))
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_review_url_sane') then
    alter table public.profiles add constraint profiles_review_url_sane check (
      google_review_url is null or (length(google_review_url) <= 500 and google_review_url ~* '^https://')
    );
  end if;
end $$;
