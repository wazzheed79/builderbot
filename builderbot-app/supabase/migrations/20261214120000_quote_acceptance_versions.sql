-- Accepted quotes stay frozen. Safe to run more than once.
-- Apply this in the Supabase SQL editor only after it has been approved.
-- Do not run this from the app. Do not apply it to the live database from a deploy.
--
-- Until it runs, an accepted quote is still locked in the app on this phone,
-- and a new version cannot be saved online (the accepted prices stay as they are).
-- After it runs, accepting stores the lines, prices, VAT, deposit, chosen option,
-- typed name, time, and whether work was asked to start inside 14 days.
-- An accepted row cannot be edited. The next version is a new number, and the
-- customer has to accept it again. Older accepted quotes count as version 1.

ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS accepted_versions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS start_within_cancellation BOOLEAN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'quotes_version_positive'
      AND conrelid = 'public.quotes'::regclass
  ) THEN
    ALTER TABLE public.quotes
      ADD CONSTRAINT quotes_version_positive CHECK (version >= 1);
  END IF;
END;
$$;

-- One immutable row per accepted version. The old unique quote_token allowed only one.
CREATE TABLE IF NOT EXISTS public.quote_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_token TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  quote_id TEXT,
  typed_name TEXT NOT NULL CHECK (length(btrim(typed_name)) > 0),
  accepted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
  client_ip TEXT,
  total_accepted NUMERIC NOT NULL CHECK (total_accepted >= 0),
  selected_option_id TEXT,
  snapshot JSONB,
  start_within_cancellation BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.quote_acceptances ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.quote_acceptances ADD COLUMN IF NOT EXISTS snapshot JSONB;
ALTER TABLE public.quote_acceptances ADD COLUMN IF NOT EXISTS start_within_cancellation BOOLEAN;

ALTER TABLE public.quote_acceptances DROP CONSTRAINT IF EXISTS quote_acceptances_quote_token_key;
CREATE UNIQUE INDEX IF NOT EXISTS quote_acceptances_token_version_key
  ON public.quote_acceptances (quote_token, version);

ALTER TABLE public.quote_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.quote_acceptances FROM PUBLIC;
REVOKE ALL ON TABLE public.quote_acceptances FROM anon;
REVOKE ALL ON TABLE public.quote_acceptances FROM authenticated;

-- Blocks price edits after acceptance. A new version must be the next number,
-- and the accepted copy is kept even if the save forgets it.
CREATE OR REPLACE FUNCTION public.protect_accepted_quote()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_old JSONB := to_jsonb(OLD);
  v_new JSONB := to_jsonb(NEW);
  v_version INT := COALESCE((v_old->>'version')::int, 1);
  v_snapshot JSONB;
  v_history JSONB;
  v_ignore TEXT[] := ARRAY[
    'updated_at', 'view_count', 'viewed_at', 'first_viewed_at', 'last_viewed_at', 'viewed_ip'
  ];
BEGIN
  IF OLD.status = 'Accepted' AND NEW.status = 'Accepted' THEN
    IF (v_old - v_ignore) IS DISTINCT FROM (v_new - v_ignore) THEN
      RAISE EXCEPTION 'An accepted quote is locked. Create a new version before changing it.';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'Accepted' AND NEW.status IS DISTINCT FROM 'Accepted' THEN
    IF COALESCE(NEW.version, 1) <> v_version + 1 THEN
      RAISE EXCEPTION 'An accepted quote is locked. Create a new version before changing it.';
    END IF;
    v_snapshot := jsonb_build_object(
      'version', v_version,
      'title', COALESCE(v_old->>'title', ''),
      'notes', COALESCE(v_old->>'notes', ''),
      'items', COALESCE(v_old->'items', '[]'::jsonb),
      'subtotal', COALESCE(v_old->'subtotal', '0'::jsonb),
      'vatEnabled', COALESCE((v_old->>'vat_enabled')::boolean, false),
      'vat', COALESCE(v_old->'vat', '0'::jsonb),
      'total', COALESCE(v_old->'total', '0'::jsonb),
      'depositPercent', COALESCE(v_old->'deposit_percent', '0'::jsonb),
      'deposit', COALESCE(v_old->'deposit', '0'::jsonb),
      'depositCovers', NULLIF(btrim(COALESCE(v_old->>'deposit_covers', '')), ''),
      'stagePayments', CASE
        WHEN jsonb_typeof(v_old->'stage_payments') = 'array' THEN v_old->'stage_payments'
        ELSE '[]'::jsonb
      END,
      'selectedOptionId', NULLIF(v_old->>'selected_option_id', ''),
      'acceptedSignatureName', NULLIF(v_old->>'accepted_signature_name', ''),
      'acceptedAt', v_old->>'accepted_at',
      'startWithinCancellation', CASE
        WHEN v_old ? 'start_within_cancellation' AND v_old->'start_within_cancellation' IS NOT NULL
          THEN v_old->'start_within_cancellation'
        ELSE NULL
      END,
      'quoteCreatedAt', v_old->>'created_at'
    );
    v_history := COALESCE(NEW.accepted_versions, OLD.accepted_versions, '[]'::jsonb);
    IF NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_history) elem
      WHERE COALESCE((elem->>'version')::int, 0) = v_version
    ) THEN
      v_history := v_history || jsonb_build_array(v_snapshot);
    END IF;
    NEW.accepted_versions := v_history;
    NEW.accepted_signature_name := NULL;
    NEW.accepted_at := NULL;
    NEW.accepted_ip := NULL;
    NEW.start_within_cancellation := NULL;
    NEW.created_at := timezone('utc'::text, now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS quotes_protect_accepted ON public.quotes;
CREATE TRIGGER quotes_protect_accepted
  BEFORE UPDATE ON public.quotes
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_accepted_quote();

REVOKE ALL ON FUNCTION public.protect_accepted_quote() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_accepted_quote() FROM anon;
REVOKE ALL ON FUNCTION public.protect_accepted_quote() FROM authenticated;

CREATE OR REPLACE FUNCTION public.get_public_quote(lookup_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quote RECORD;
  v_profile RECORD;
  v_validity_days INT := 30;
BEGIN
  IF lookup_token IS NULL OR lookup_token !~ '^q_[A-Za-z0-9]{14,}$' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE token = lookup_token;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE owner_id = v_quote.owner_id;
  IF v_quote.validity_days IS NOT NULL THEN
    v_validity_days := v_quote.validity_days;
  ELSIF FOUND AND v_profile.quote_validity_days IS NOT NULL THEN
    v_validity_days := v_profile.quote_validity_days;
  END IF;

  IF v_quote.status IN ('Sent', 'Viewed') AND (v_quote.created_at + (v_validity_days || ' days')::interval) < now() THEN
    UPDATE public.quotes SET status = 'Expired', updated_at = now() WHERE token = lookup_token;
    v_quote.status := 'Expired';
  END IF;

  RETURN jsonb_build_object(
    'quote', jsonb_build_object(
      'id', v_quote.id,
      'token', v_quote.token,
      'clientName', v_quote.client_name,
      'clientCompany', v_quote.client_company,
      'clientAddress', v_quote.client_address,
      'clientPhone', v_quote.client_phone,
      'clientEmail', v_quote.client_email,
      'title', v_quote.title,
      'notes', v_quote.notes,
      'items', v_quote.items,
      'photos', COALESCE(v_quote.photos, '[]'::jsonb),
      'subtotal', v_quote.subtotal,
      'vatEnabled', v_quote.vat_enabled,
      'vat', v_quote.vat,
      'total', v_quote.total,
      'depositPercent', v_quote.deposit_percent,
      'deposit', v_quote.deposit,
      'depositCovers', NULLIF(btrim(COALESCE(v_quote.deposit_covers, '')), ''),
      'stagePayments', COALESCE(v_quote.stage_payments, '[]'::jsonb),
      'status', v_quote.status,
      'viewedAt', v_quote.viewed_at,
      'viewCount', COALESCE(v_quote.view_count, 0),
      'options', v_quote.options,
      'selectedOptionId', v_quote.selected_option_id,
      'acceptedSignatureName', v_quote.accepted_signature_name,
      'acceptedAt', v_quote.accepted_at,
      'version', COALESCE(v_quote.version, 1),
      'startWithinCancellation', v_quote.start_within_cancellation,
      'acceptedVersions', COALESCE(v_quote.accepted_versions, '[]'::jsonb),
      'rejectedReason', v_quote.rejected_reason,
      'rejectedAt', v_quote.rejected_at,
      'createdAt', v_quote.created_at,
      'validityDays', v_validity_days
    ),
    'contractor', jsonb_build_object(
      'companyName', CASE
        WHEN v_profile.company_name IS NULL THEN NULL
        WHEN lower(btrim(v_profile.company_name)) IN ('', 'trade contractor services') THEN NULL
        ELSE btrim(v_profile.company_name)
      END,
      'tradingName', v_profile.trading_name,
      'ownerName', v_profile.owner_name,
      'trade', v_profile.trade,
      'phone', v_profile.phone,
      'email', v_profile.email,
      'address', v_profile.address,
      'accreditations', COALESCE(v_profile.accreditations, '[]'::jsonb),
      'termsAndConditions', v_profile.terms_and_conditions,
      'vatRegistered', v_profile.vat_registered,
      'vatNumber', v_profile.vat_number,
      'bankName', CASE WHEN v_quote.status = 'Accepted' THEN v_profile.bank_name ELSE NULL END,
      'bankSortCode', CASE WHEN v_quote.status = 'Accepted' THEN v_profile.bank_sort_code ELSE NULL END,
      'bankAccountNumber', CASE WHEN v_quote.status = 'Accepted' THEN v_profile.bank_account_number ELSE NULL END
    ),
    'isExpired', v_quote.status = 'Expired'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_quote(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_quote(TEXT) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.submit_public_quote_decision(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.submit_public_quote_decision(
  lookup_token TEXT,
  new_decision TEXT,
  p_signature_name TEXT DEFAULT NULL,
  p_decline_reason TEXT DEFAULT NULL,
  p_client_ip TEXT DEFAULT NULL,
  p_selected_option TEXT DEFAULT NULL,
  p_start_within_cancellation BOOLEAN DEFAULT FALSE,
  p_seen_total NUMERIC DEFAULT NULL,
  p_seen_vat NUMERIC DEFAULT NULL,
  p_seen_deposit NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quote RECORD;
  v_profile RECORD;
  v_option JSONB;
  v_validity_days INT := 30;
  v_now TIMESTAMP WITH TIME ZONE := timezone('utc'::text, now());
  v_name TEXT;
  v_total NUMERIC;
  v_vat NUMERIC;
  v_deposit NUMERIC;
  v_subtotal NUMERIC;
  v_items JSONB;
  v_option_id TEXT;
  v_option_label TEXT;
  v_version INT;
  v_snapshot JSONB;
  v_history JSONB;
  v_changed TEXT := 'This quote has changed. Open the link again and check the prices before you accept.';
BEGIN
  IF lookup_token IS NULL OR lookup_token !~ '^q_[A-Za-z0-9]{14,}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Quote not found.');
  END IF;

  IF new_decision NOT IN ('Accepted', 'Rejected') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid decision. Only Accepted or Rejected is allowed.');
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE token = lookup_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Quote not found.');
  END IF;

  IF v_quote.status NOT IN ('Sent', 'Viewed') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Quote cannot be modified. Current status: ' || v_quote.status
    );
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE owner_id = v_quote.owner_id;
  IF v_quote.validity_days IS NOT NULL THEN
    v_validity_days := v_quote.validity_days;
  ELSIF FOUND AND v_profile.quote_validity_days IS NOT NULL THEN
    v_validity_days := v_profile.quote_validity_days;
  END IF;

  IF (v_quote.created_at + (v_validity_days || ' days')::interval) < v_now THEN
    UPDATE public.quotes SET status = 'Expired', updated_at = v_now WHERE token = lookup_token;
    RETURN jsonb_build_object('success', false, 'error', 'This quote has expired and can no longer be accepted.');
  END IF;

  IF new_decision = 'Accepted' THEN
    v_name := substr(trim(COALESCE(p_signature_name, '')), 1, 100);
    IF length(v_name) = 0 THEN
      RETURN jsonb_build_object('success', false, 'error', 'A typed acceptance name is required to accept.');
    END IF;

    IF jsonb_typeof(v_quote.options) = 'array' AND jsonb_array_length(v_quote.options) > 1 THEN
      IF p_selected_option IS NULL OR length(trim(p_selected_option)) = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Choose Standard, Better, or Premium before you accept.');
      END IF;
      SELECT elem INTO v_option
      FROM jsonb_array_elements(v_quote.options) elem
      WHERE elem->>'id' = p_selected_option
      LIMIT 1;
      IF v_option IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Choose Standard, Better, or Premium before you accept.');
      END IF;
    END IF;

    v_total := CASE WHEN v_option IS NULL THEN v_quote.total ELSE (v_option->>'total')::numeric END;
    v_vat := CASE WHEN v_option IS NULL THEN v_quote.vat ELSE (v_option->>'vat')::numeric END;
    v_deposit := CASE WHEN v_option IS NULL THEN v_quote.deposit ELSE (v_option->>'deposit')::numeric END;
    v_subtotal := CASE WHEN v_option IS NULL THEN v_quote.subtotal ELSE (v_option->>'subtotal')::numeric END;
    v_items := CASE WHEN v_option IS NULL THEN v_quote.items ELSE v_option->'items' END;
    v_option_id := CASE
      WHEN v_option IS NOT NULL THEN NULLIF(substr(trim(p_selected_option), 1, 80), '')
      ELSE NULLIF(substr(COALESCE(v_quote.selected_option_id, ''), 1, 80), '')
    END;
    v_option_label := CASE WHEN v_option IS NULL THEN NULL ELSE NULLIF(substr(COALESCE(v_option->>'label', ''), 1, 80), '') END;
    v_version := COALESCE(v_quote.version, 1);

    -- The prices the customer is looking at have to be the prices being stored.
    IF p_seen_total IS NOT NULL AND round(p_seen_total, 2) IS DISTINCT FROM round(COALESCE(v_total, 0), 2) THEN
      RETURN jsonb_build_object('success', false, 'error', v_changed);
    END IF;
    IF p_seen_vat IS NOT NULL AND round(p_seen_vat, 2) IS DISTINCT FROM round(COALESCE(v_vat, 0), 2) THEN
      RETURN jsonb_build_object('success', false, 'error', v_changed);
    END IF;
    IF p_seen_deposit IS NOT NULL AND round(p_seen_deposit, 2) IS DISTINCT FROM round(COALESCE(v_deposit, 0), 2) THEN
      RETURN jsonb_build_object('success', false, 'error', v_changed);
    END IF;

    v_snapshot := jsonb_build_object(
      'version', v_version,
      'title', COALESCE(v_quote.title, ''),
      'notes', COALESCE(v_quote.notes, ''),
      'items', COALESCE(v_items, '[]'::jsonb),
      'subtotal', v_subtotal,
      'vatEnabled', COALESCE(v_quote.vat_enabled, false),
      'vat', v_vat,
      'total', v_total,
      'depositPercent', v_quote.deposit_percent,
      'deposit', v_deposit,
      'depositCovers', NULLIF(btrim(COALESCE(v_quote.deposit_covers, '')), ''),
      'stagePayments', COALESCE(v_quote.stage_payments, '[]'::jsonb),
      'selectedOptionId', v_option_id,
      'selectedOptionLabel', v_option_label,
      'acceptedSignatureName', v_name,
      'acceptedAt', v_now,
      'startWithinCancellation', COALESCE(p_start_within_cancellation, false),
      'quoteCreatedAt', v_quote.created_at
    );

    SELECT COALESCE(jsonb_agg(elem ORDER BY COALESCE((elem->>'version')::int, 0)), '[]'::jsonb)
      INTO v_history
    FROM jsonb_array_elements(COALESCE(v_quote.accepted_versions, '[]'::jsonb)) elem
    WHERE COALESCE((elem->>'version')::int, 0) <> v_version;
    v_history := v_history || jsonb_build_array(v_snapshot);

    UPDATE public.quotes
    SET status = 'Accepted',
        accepted_signature_name = v_name,
        accepted_at = v_now,
        accepted_ip = NULLIF(substr(COALESCE(p_client_ip, ''), 1, 64), ''),
        items = v_items,
        subtotal = v_subtotal,
        vat = v_vat,
        total = v_total,
        deposit = v_deposit,
        selected_option_id = CASE WHEN v_option IS NULL THEN selected_option_id ELSE v_option_id END,
        version = v_version,
        accepted_versions = v_history,
        start_within_cancellation = COALESCE(p_start_within_cancellation, false),
        updated_at = v_now
    WHERE token = lookup_token;

    INSERT INTO public.quote_acceptances (
      quote_token,
      version,
      quote_id,
      typed_name,
      accepted_at,
      client_ip,
      total_accepted,
      selected_option_id,
      snapshot,
      start_within_cancellation
    ) VALUES (
      lookup_token,
      v_version,
      v_quote.id,
      v_name,
      v_now,
      NULLIF(substr(COALESCE(p_client_ip, ''), 1, 64), ''),
      v_total,
      v_option_id,
      v_snapshot,
      COALESCE(p_start_within_cancellation, false)
    );

  ELSIF new_decision = 'Rejected' THEN
    UPDATE public.quotes
    SET status = 'Rejected',
        rejected_reason = substr(COALESCE(trim(p_decline_reason), ''), 1, 1000),
        rejected_at = v_now,
        rejected_ip = NULLIF(substr(COALESCE(p_client_ip, ''), 1, 64), ''),
        updated_at = v_now
    WHERE token = lookup_token;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'status', new_decision,
    'depositCovers', NULLIF(btrim(COALESCE(v_quote.deposit_covers, '')), ''),
    'stagePayments', COALESCE(v_quote.stage_payments, '[]'::jsonb),
    'acceptedAt', CASE WHEN new_decision = 'Accepted' THEN v_now ELSE NULL END,
    'version', CASE WHEN new_decision = 'Accepted' THEN COALESCE(v_quote.version, 1) ELSE NULL END,
    'startWithinCancellation', CASE WHEN new_decision = 'Accepted' THEN COALESCE(p_start_within_cancellation, false) ELSE NULL END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_public_quote_decision(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_public_quote_decision(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, NUMERIC, NUMERIC, NUMERIC) FROM anon;
REVOKE ALL ON FUNCTION public.submit_public_quote_decision(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, NUMERIC, NUMERIC, NUMERIC) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.submit_public_quote_decision(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, NUMERIC, NUMERIC, NUMERIC) TO service_role;
