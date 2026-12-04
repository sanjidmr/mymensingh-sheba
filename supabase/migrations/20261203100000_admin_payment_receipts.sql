CREATE SEQUENCE IF NOT EXISTS public.payment_receipt_number_seq;

CREATE TABLE IF NOT EXISTS public.payment_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_id TEXT NOT NULL UNIQUE,
    verification_reference TEXT NOT NULL UNIQUE,
    idempotency_key UUID NOT NULL UNIQUE,
    source_type TEXT NOT NULL DEFAULT 'manual'
        CHECK (source_type IN ('manual', 'service_request', 'vehicle_request', 'vehicle_booking')),
    source_request_id UUID,
    request_reference TEXT NOT NULL DEFAULT '' CHECK (char_length(request_reference) <= 200),
    customer_name TEXT NOT NULL CHECK (char_length(trim(customer_name)) BETWEEN 1 AND 200),
    customer_phone TEXT NOT NULL CHECK (char_length(trim(customer_phone)) BETWEEN 6 AND 32),
    service_slug TEXT NOT NULL CHECK (char_length(trim(service_slug)) BETWEEN 1 AND 100),
    service_name TEXT NOT NULL CHECK (char_length(trim(service_name)) BETWEEN 1 AND 200),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount > 0),
    advance_amount NUMERIC(12, 2) NOT NULL CHECK (advance_amount >= 0),
    due_amount NUMERIC(12, 2) NOT NULL CHECK (due_amount >= 0),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'partially_paid', 'unpaid')),
    notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
    created_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT payment_receipts_advance_limit CHECK (advance_amount <= total_amount),
    CONSTRAINT payment_receipts_due_consistency CHECK (due_amount = total_amount - advance_amount),
    CONSTRAINT payment_receipts_status_consistency CHECK (
        (advance_amount = total_amount AND payment_status = 'paid')
        OR (advance_amount > 0 AND advance_amount < total_amount AND payment_status = 'partially_paid')
        OR (advance_amount = 0 AND payment_status = 'unpaid')
    ),
    CONSTRAINT payment_receipts_source_consistency CHECK (
        (source_type = 'manual' AND source_request_id IS NULL)
        OR (source_type <> 'manual' AND source_request_id IS NOT NULL)
    ),
    CONSTRAINT payment_receipts_source_unique UNIQUE (source_type, source_request_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_created_at
    ON public.payment_receipts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_receipts_customer_name
    ON public.payment_receipts (lower(customer_name));
CREATE INDEX IF NOT EXISTS idx_payment_receipts_customer_phone
    ON public.payment_receipts (customer_phone);

CREATE OR REPLACE FUNCTION public.set_payment_receipt_identity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    NEW.created_at := NOW();
    NEW.receipt_id := 'MSR-' ||
        TO_CHAR(NEW.created_at AT TIME ZONE 'Asia/Dhaka', 'YYYYMMDD') || '-' ||
        LPAD(NEXTVAL('public.payment_receipt_number_seq'::regclass)::TEXT, 8, '0');
    NEW.verification_reference := UPPER(REPLACE(GEN_RANDOM_UUID()::TEXT, '-', ''));
    NEW.due_amount := NEW.total_amount - NEW.advance_amount;
    NEW.payment_status := CASE
        WHEN NEW.advance_amount = NEW.total_amount THEN 'paid'
        WHEN NEW.advance_amount > 0 THEN 'partially_paid'
        ELSE 'unpaid'
    END;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payment_receipt_identity ON public.payment_receipts;
CREATE TRIGGER trg_payment_receipt_identity
BEFORE INSERT ON public.payment_receipts
FOR EACH ROW EXECUTE FUNCTION public.set_payment_receipt_identity();

CREATE OR REPLACE FUNCTION public.prevent_payment_receipt_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'Payment receipts are immutable'
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_payment_receipt_immutable ON public.payment_receipts;
CREATE TRIGGER trg_payment_receipt_immutable
BEFORE UPDATE OR DELETE ON public.payment_receipts
FOR EACH ROW EXECUTE FUNCTION public.prevent_payment_receipt_mutation();

ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins view payment receipts" ON public.payment_receipts;
CREATE POLICY "Admins view payment receipts"
    ON public.payment_receipts
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Admins create payment receipts" ON public.payment_receipts;
CREATE POLICY "Admins create payment receipts"
    ON public.payment_receipts
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

REVOKE ALL ON public.payment_receipts FROM PUBLIC, anon;
REVOKE ALL ON public.payment_receipt_number_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.payment_receipts TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
