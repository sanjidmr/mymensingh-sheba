ALTER TABLE public.payment_receipts
    ADD COLUMN IF NOT EXISTS receipt_type TEXT NOT NULL DEFAULT 'booking_confirmation',
    ADD COLUMN IF NOT EXISTS current_payment_amount NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS previous_paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_paid_amount NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS payment_method TEXT,
    ADD COLUMN IF NOT EXISTS transaction_reference TEXT;

DROP TRIGGER IF EXISTS trg_payment_receipt_immutable ON public.payment_receipts;

UPDATE public.payment_receipts
SET current_payment_amount = COALESCE(advance_amount, 0),
    total_paid_amount = COALESCE(advance_amount, 0),
    previous_paid_amount = 0,
    receipt_type = CASE
        WHEN COALESCE(advance_amount, 0) = 0 THEN 'booking_confirmation'
        WHEN advance_amount = total_amount THEN 'full_payment'
        ELSE 'advance_payment'
    END;

CREATE TRIGGER trg_payment_receipt_immutable
BEFORE UPDATE OR DELETE ON public.payment_receipts
FOR EACH ROW EXECUTE FUNCTION public.prevent_payment_receipt_mutation();

ALTER TABLE public.payment_receipts
    ALTER COLUMN current_payment_amount SET NOT NULL,
    ALTER COLUMN total_paid_amount SET NOT NULL,
    DROP CONSTRAINT IF EXISTS payment_receipts_advance_limit,
    DROP CONSTRAINT IF EXISTS payment_receipts_due_consistency,
    DROP CONSTRAINT IF EXISTS payment_receipts_status_consistency,
    DROP CONSTRAINT IF EXISTS payment_receipts_source_unique;

ALTER TABLE public.payment_receipts
    ADD CONSTRAINT payment_receipts_current_payment_nonnegative
        CHECK (current_payment_amount >= 0),
    ADD CONSTRAINT payment_receipts_previous_payment_nonnegative
        CHECK (previous_paid_amount >= 0),
    ADD CONSTRAINT payment_receipts_total_paid_limit
        CHECK (total_paid_amount BETWEEN 0 AND total_amount),
    ADD CONSTRAINT payment_receipts_transaction_total
        CHECK (total_paid_amount = previous_paid_amount + current_payment_amount),
    ADD CONSTRAINT payment_receipts_due_consistency
        CHECK (due_amount = total_amount - total_paid_amount),
    ADD CONSTRAINT payment_receipts_status_consistency
        CHECK (
            (total_paid_amount = total_amount AND payment_status = 'paid')
            OR (total_paid_amount > 0 AND total_paid_amount < total_amount AND payment_status = 'partially_paid')
            OR (total_paid_amount = 0 AND payment_status = 'unpaid')
        ),
    ADD CONSTRAINT payment_receipts_type_consistency
        CHECK (
            (receipt_type = 'booking_confirmation'
                AND previous_paid_amount = 0 AND current_payment_amount = 0 AND total_paid_amount = 0)
            OR (receipt_type = 'advance_payment'
                AND previous_paid_amount = 0 AND current_payment_amount > 0 AND total_paid_amount < total_amount)
            OR (receipt_type = 'partial_payment'
                AND previous_paid_amount > 0 AND current_payment_amount > 0 AND total_paid_amount < total_amount)
            OR (receipt_type = 'full_payment'
                AND current_payment_amount > 0 AND total_paid_amount = total_amount)
        ),
    ADD CONSTRAINT payment_receipts_method_length
        CHECK (payment_method IS NULL OR char_length(payment_method) <= 100),
    ADD CONSTRAINT payment_receipts_transaction_reference_length
        CHECK (transaction_reference IS NULL OR char_length(transaction_reference) <= 200);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_source_created
    ON public.payment_receipts (source_type, source_request_id, created_at);

CREATE OR REPLACE FUNCTION public.set_payment_receipt_identity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    NEW.created_at := CLOCK_TIMESTAMP();
    NEW.receipt_id := 'MSR-' ||
        TO_CHAR(NEW.created_at AT TIME ZONE 'Asia/Dhaka', 'YYYYMMDD') || '-' ||
        LPAD(NEXTVAL('public.payment_receipt_number_seq'::regclass)::TEXT, 8, '0');
    NEW.verification_reference := UPPER(REPLACE(GEN_RANDOM_UUID()::TEXT, '-', ''));
    NEW.advance_amount := NEW.current_payment_amount;
    NEW.due_amount := NEW.total_amount - NEW.total_paid_amount;
    NEW.payment_status := CASE
        WHEN NEW.total_paid_amount = NEW.total_amount THEN 'paid'
        WHEN NEW.total_paid_amount > 0 THEN 'partially_paid'
        ELSE 'unpaid'
    END;
    NEW.receipt_type := CASE
        WHEN NEW.current_payment_amount = 0 THEN 'booking_confirmation'
        WHEN NEW.total_paid_amount = NEW.total_amount THEN 'full_payment'
        WHEN NEW.previous_paid_amount = 0 THEN 'advance_payment'
        ELSE 'partial_payment'
    END;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_admin_payment_receipt(
    p_idempotency_key UUID,
    p_source_type TEXT,
    p_source_id UUID,
    p_request_reference TEXT,
    p_customer_name TEXT,
    p_customer_phone TEXT,
    p_service_slug TEXT,
    p_service_name TEXT,
    p_total_amount NUMERIC,
    p_current_payment_amount NUMERIC,
    p_payment_method TEXT,
    p_transaction_reference TEXT,
    p_notes TEXT,
    p_created_by UUID
)
RETURNS TABLE (
    receipt_uuid UUID,
    receipt_number TEXT,
    was_duplicate BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    existing_receipt public.payment_receipts%ROWTYPE;
    created_receipt public.payment_receipts%ROWTYPE;
    previous_paid NUMERIC(12, 2) := 0;
    previous_total NUMERIC(12, 2);
    previous_count BIGINT := 0;
    new_total_paid NUMERIC(12, 2);
    new_receipt_type TEXT;
    new_payment_status TEXT;
BEGIN
    IF NOT public.is_admin()
       AND COALESCE(CURRENT_SETTING('request.jwt.claim.role', TRUE), '') <> 'service_role' THEN
        RAISE EXCEPTION 'admin access required' USING ERRCODE = '42501';
    END IF;

    IF p_idempotency_key IS NULL
       OR p_source_type IS NULL
       OR p_source_type NOT IN ('manual', 'service_request', 'vehicle_request', 'vehicle_booking')
       OR (p_source_type = 'manual' AND p_source_id IS NOT NULL)
       OR (p_source_type <> 'manual' AND p_source_id IS NULL) THEN
        RAISE EXCEPTION 'receipt source is invalid' USING ERRCODE = '22023';
    END IF;
    IF char_length(btrim(COALESCE(p_customer_name, ''))) NOT BETWEEN 1 AND 200
       OR char_length(btrim(COALESCE(p_customer_phone, ''))) NOT BETWEEN 6 AND 32
       OR char_length(btrim(COALESCE(p_service_slug, ''))) NOT BETWEEN 1 AND 100
       OR char_length(btrim(COALESCE(p_service_name, ''))) NOT BETWEEN 1 AND 200
       OR char_length(COALESCE(p_request_reference, '')) > 200
       OR char_length(COALESCE(p_notes, '')) > 2000
       OR char_length(COALESCE(p_payment_method, '')) > 100
       OR char_length(COALESCE(p_transaction_reference, '')) > 200 THEN
        RAISE EXCEPTION 'receipt details are invalid' USING ERRCODE = '22023';
    END IF;
    IF p_total_amount IS NULL OR p_total_amount <= 0 OR p_total_amount > 9999999999.99
       OR p_total_amount <> ROUND(p_total_amount, 2)
       OR p_current_payment_amount IS NULL OR p_current_payment_amount < 0
       OR p_current_payment_amount <> ROUND(p_current_payment_amount, 2)
       OR p_current_payment_amount > p_total_amount THEN
        RAISE EXCEPTION 'payment amount is invalid' USING ERRCODE = '22023';
    END IF;
    IF p_created_by IS NOT NULL AND auth.uid() IS NOT NULL AND p_created_by <> auth.uid() THEN
        RAISE EXCEPTION 'receipt creator does not match the authenticated admin' USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('payment-receipt-idempotency'),
        pg_catalog.hashtext(p_idempotency_key::TEXT)
    );
    SELECT r.* INTO existing_receipt
    FROM public.payment_receipts r
    WHERE r.idempotency_key = p_idempotency_key;
    IF FOUND THEN
        receipt_uuid := existing_receipt.id;
        receipt_number := existing_receipt.receipt_id;
        was_duplicate := TRUE;
        RETURN NEXT;
        RETURN;
    END IF;

    IF p_source_id IS NOT NULL THEN
        PERFORM pg_catalog.pg_advisory_xact_lock(
            pg_catalog.hashtext('payment-receipt-source:' || p_source_type),
            pg_catalog.hashtext(p_source_id::TEXT)
        );
        SELECT COALESCE(SUM(r.current_payment_amount), 0),
               MAX(r.total_amount),
               COUNT(*)
        INTO previous_paid, previous_total, previous_count
        FROM public.payment_receipts r
        WHERE r.source_type = p_source_type
          AND r.source_request_id = p_source_id;

        IF previous_count > 0 THEN
            IF p_total_amount <> previous_total THEN
                RAISE EXCEPTION 'service total cannot change after a payment receipt has been issued' USING ERRCODE = '22023';
            END IF;
            IF p_current_payment_amount = 0 THEN
                RAISE EXCEPTION 'a booking receipt already exists; enter a new payment amount' USING ERRCODE = '22023';
            END IF;
        END IF;
    END IF;

    new_total_paid := previous_paid + p_current_payment_amount;
    IF new_total_paid > p_total_amount THEN
        RAISE EXCEPTION 'payment exceeds the remaining due amount' USING ERRCODE = '22023';
    END IF;

    new_receipt_type := CASE
        WHEN p_current_payment_amount = 0 THEN 'booking_confirmation'
        WHEN new_total_paid = p_total_amount THEN 'full_payment'
        WHEN previous_paid = 0 THEN 'advance_payment'
        ELSE 'partial_payment'
    END;
    new_payment_status := CASE
        WHEN new_total_paid = p_total_amount THEN 'paid'
        WHEN new_total_paid > 0 THEN 'partially_paid'
        ELSE 'unpaid'
    END;

    INSERT INTO public.payment_receipts (
        idempotency_key, source_type, source_request_id, request_reference,
        customer_name, customer_phone, service_slug, service_name,
        total_amount, advance_amount, current_payment_amount,
        previous_paid_amount, total_paid_amount, due_amount, payment_status,
        receipt_type, payment_method, transaction_reference, notes, created_by
    ) VALUES (
        p_idempotency_key, p_source_type, p_source_id, COALESCE(BTRIM(p_request_reference), ''),
        BTRIM(p_customer_name), BTRIM(p_customer_phone), BTRIM(p_service_slug), BTRIM(p_service_name),
        p_total_amount, p_current_payment_amount, p_current_payment_amount,
        previous_paid, new_total_paid, p_total_amount - new_total_paid, new_payment_status,
        new_receipt_type, NULLIF(BTRIM(p_payment_method), ''), NULLIF(BTRIM(p_transaction_reference), ''),
        COALESCE(p_notes, ''), COALESCE(p_created_by, auth.uid())
    )
    RETURNING id, receipt_id INTO created_receipt.id, created_receipt.receipt_id;

    receipt_uuid := created_receipt.id;
    receipt_number := created_receipt.receipt_id;
    was_duplicate := FALSE;
    RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.create_admin_payment_receipt(
    UUID, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_admin_payment_receipt(
    UUID, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID
) TO authenticated, service_role;

REVOKE INSERT ON public.payment_receipts FROM authenticated;

NOTIFY pgrst, 'reload schema';
