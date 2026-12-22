-- What a quote's price assumes, and what it does not include.
-- Safe to run more than once. Until this runs, the two notes stay on the trade's phone
-- and the customer link shows the quote without them.

ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS not_included TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS price_assumes TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotes_scope_notes_length') THEN
    ALTER TABLE public.quotes ADD CONSTRAINT quotes_scope_notes_length CHECK (
      (not_included IS NULL OR length(not_included) <= 600)
      AND (price_assumes IS NULL OR length(price_assumes) <= 600)
    );
  END IF;
END $$;

-- The accepted record keeps both notes, so what the customer agreed is fixed.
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
  -- Accepting: add what the price assumes and leaves out to the saved record of this version.
  IF NEW.status = 'Accepted' AND OLD.status IS DISTINCT FROM 'Accepted'
     AND jsonb_typeof(NEW.accepted_versions) = 'array' THEN
    SELECT COALESCE(jsonb_agg(
      CASE WHEN COALESCE((elem->>'version')::int, 0) = COALESCE(NEW.version, 1)
        THEN elem || jsonb_build_object(
          'notIncluded', NULLIF(btrim(COALESCE(NEW.not_included, '')), ''),
          'priceAssumes', NULLIF(btrim(COALESCE(NEW.price_assumes, '')), ''))
        ELSE elem END
      ORDER BY ord), '[]'::jsonb)
      INTO v_history
    FROM jsonb_array_elements(NEW.accepted_versions) WITH ORDINALITY AS t(elem, ord);
    NEW.accepted_versions := v_history;
    RETURN NEW;
  END IF;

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
      'notIncluded', NULLIF(btrim(COALESCE(v_old->>'not_included', '')), ''),
      'priceAssumes', NULLIF(btrim(COALESCE(v_old->>'price_assumes', '')), ''),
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

REVOKE ALL ON FUNCTION public.protect_accepted_quote() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_accepted_quote() FROM anon;
REVOKE ALL ON FUNCTION public.protect_accepted_quote() FROM authenticated;

-- The customer link reads both notes.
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
      'notIncluded', NULLIF(btrim(COALESCE(v_quote.not_included, '')), ''),
      'priceAssumes', NULLIF(btrim(COALESCE(v_quote.price_assumes, '')), ''),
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

-- The signed acceptance row keeps both notes too.
CREATE OR REPLACE FUNCTION public.add_scope_notes_to_acceptance()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_quote RECORD;
BEGIN
  SELECT not_included, price_assumes INTO v_quote FROM public.quotes WHERE token = NEW.quote_token;
  IF FOUND THEN
    NEW.snapshot := COALESCE(NEW.snapshot, '{}'::jsonb) || jsonb_build_object(
      'notIncluded', NULLIF(btrim(COALESCE(v_quote.not_included, '')), ''),
      'priceAssumes', NULLIF(btrim(COALESCE(v_quote.price_assumes, '')), '')
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS quote_acceptances_scope_notes ON public.quote_acceptances;
CREATE TRIGGER quote_acceptances_scope_notes
  BEFORE INSERT ON public.quote_acceptances
  FOR EACH ROW
  EXECUTE FUNCTION public.add_scope_notes_to_acceptance();

REVOKE ALL ON FUNCTION public.add_scope_notes_to_acceptance() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_scope_notes_to_acceptance() FROM anon;
REVOKE ALL ON FUNCTION public.add_scope_notes_to_acceptance() FROM authenticated;
