-- Replace request intake for the legacy home, tutor and vehicle services with
-- direct provider contact. Keep old rows intact for audit/history.

CREATE OR REPLACE FUNCTION public.reject_retired_service_request_workflow()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF LOWER(BTRIM(NEW.service_slug)) IN (
        'home-tutor',
        'home_tutor',
        'electrician',
        'plumber',
        'ac-fridge',
        'ac_fridge',
        'ac-repair',
        'ac_repair',
        'fridge-repair',
        'fridge_repair',
        'basha-paltano',
        'home-moving',
        'home_moving',
        'gari',
        'auto',
        'cng',
        'car',
        'vehicle',
        'gari-auto-cng',
        'gari_auto_cng'
    ) THEN
        RAISE EXCEPTION 'This service now uses direct provider contact';
    END IF;

    IF TG_OP = 'UPDATE' AND LOWER(BTRIM(OLD.service_slug)) IN (
        'home-tutor',
        'home_tutor',
        'electrician',
        'plumber',
        'ac-fridge',
        'ac_fridge',
        'ac-repair',
        'ac_repair',
        'fridge-repair',
        'fridge_repair',
        'basha-paltano',
        'home-moving',
        'home_moving',
        'gari',
        'auto',
        'cng',
        'car',
        'vehicle',
        'gari-auto-cng',
        'gari_auto_cng'
    ) AND NEW.status IS DISTINCT FROM OLD.status THEN
        RAISE EXCEPTION 'Request status management is retired for this service';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reject_retired_service_requests ON public.service_requests;
CREATE TRIGGER trg_reject_retired_service_requests
BEFORE INSERT OR UPDATE OF status ON public.service_requests
FOR EACH ROW EXECUTE FUNCTION public.reject_retired_service_request_workflow();

DROP TRIGGER IF EXISTS trg_notif_service_request ON public.service_requests;
DROP TRIGGER IF EXISTS trg_service_requests_admin_email_outbox ON public.service_requests;
DROP TRIGGER IF EXISTS trg_non_new_service_requests_admin_telegram_outbox ON public.service_requests;
DROP TRIGGER IF EXISTS trg_service_requests_admin_telegram_outbox ON public.service_requests;
DROP TRIGGER IF EXISTS trg_notif_vehicle_request ON public.vehicle_requests;
DROP TRIGGER IF EXISTS trg_vehicle_requests_admin_telegram_outbox ON public.vehicle_requests;
DROP TRIGGER IF EXISTS trg_vehicle_bookings_admin_email_outbox ON public.vehicle_bookings;
DROP TRIGGER IF EXISTS trg_vehicle_bookings_admin_telegram_outbox ON public.vehicle_bookings;

-- Keep shared request notifications for unaffected services such as kajer-bua.
CREATE TRIGGER trg_notif_service_request
AFTER INSERT ON public.service_requests
FOR EACH ROW
WHEN (LOWER(BTRIM(NEW.service_slug)) NOT IN (
    'home-tutor', 'home_tutor', 'electrician', 'plumber', 'ac-fridge', 'ac_fridge',
    'ac-repair', 'ac_repair', 'fridge-repair', 'fridge_repair', 'basha-paltano',
    'home-moving', 'home_moving', 'gari', 'auto', 'cng', 'car', 'vehicle',
    'gari-auto-cng', 'gari_auto_cng'
))
EXECUTE FUNCTION public.notif_service_request_inserted();

CREATE TRIGGER trg_service_requests_admin_email_outbox
AFTER INSERT ON public.service_requests
FOR EACH ROW
WHEN (LOWER(BTRIM(NEW.service_slug)) NOT IN (
    'home-tutor', 'home_tutor', 'electrician', 'plumber', 'ac-fridge', 'ac_fridge',
    'ac-repair', 'ac_repair', 'fridge-repair', 'fridge_repair', 'basha-paltano',
    'home-moving', 'home_moving', 'gari', 'auto', 'cng', 'car', 'vehicle',
    'gari-auto-cng', 'gari_auto_cng'
))
EXECUTE FUNCTION public.enqueue_admin_telegram_outbox_event();

CREATE TRIGGER trg_service_requests_admin_telegram_outbox
AFTER INSERT ON public.service_requests
FOR EACH ROW
WHEN (LOWER(BTRIM(NEW.service_slug)) NOT IN (
    'home-tutor', 'home_tutor', 'electrician', 'plumber', 'ac-fridge', 'ac_fridge',
    'ac-repair', 'ac_repair', 'fridge-repair', 'fridge_repair', 'basha-paltano',
    'home-moving', 'home_moving', 'gari', 'auto', 'cng', 'car', 'vehicle',
    'gari-auto-cng', 'gari_auto_cng'
))
EXECUTE FUNCTION public.enqueue_admin_telegram_event();

CREATE TRIGGER trg_non_new_service_requests_admin_telegram_outbox
AFTER INSERT ON public.service_requests
FOR EACH ROW
WHEN (
    NEW.status IS DISTINCT FROM 'new'
    AND LOWER(BTRIM(NEW.service_slug)) NOT IN (
        'home-tutor', 'home_tutor', 'electrician', 'plumber', 'ac-fridge', 'ac_fridge',
        'ac-repair', 'ac_repair', 'fridge-repair', 'fridge_repair', 'basha-paltano',
        'home-moving', 'home_moving', 'gari', 'auto', 'cng', 'car', 'vehicle',
        'gari-auto-cng', 'gari_auto_cng'
    )
)
EXECUTE FUNCTION public.enqueue_non_new_service_request_admin_telegram();

-- These request tables serve only vehicle booking/request intake. Do not drop
-- them: historical rows may be needed for financial and audit records.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
    ON TABLE public.vehicle_requests FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
    ON TABLE public.vehicle_bookings FROM anon, authenticated;
DROP FUNCTION IF EXISTS public.fn_submit_vehicle_request(
    UUID, TEXT, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, INTEGER, TEXT, INTEGER,
    TEXT, NUMERIC, TEXT, UUID
);

CREATE OR REPLACE FUNCTION public.fn_authenticated_provider_contact(
    p_provider_type TEXT,
    p_provider_id UUID
)
RETURNS TABLE (provider_name TEXT, contact_phone TEXT)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT t.full_name, t.private_phone
    FROM public.home_tutor_profiles AS t
    WHERE p_provider_type = 'home-tutor'
      AND t.id = p_provider_id
      AND t.status = 'approved'
      AND auth.uid() IS NOT NULL
      AND EXISTS (
          SELECT 1
          FROM public.profiles AS p
          WHERE p.id = auth.uid()
            AND p.status = 'active'
            AND p.role IN ('customer', 'admin')
      )
      AND NULLIF(BTRIM(t.private_phone), '') IS NOT NULL

    UNION ALL

    SELECT COALESCE(NULLIF(BTRIM(v.operator_bn), ''), v.title_bn),
           COALESCE(NULLIF(BTRIM(v.contact_phone_private), ''), v.contact_phone_public)
    FROM public.service_listings AS v
    WHERE p_provider_type = 'vehicle'
      AND v.id = p_provider_id
      AND v.category = 'vehicle'
      AND v.status = 'approved'
      AND v.is_active IS TRUE
      AND auth.uid() IS NOT NULL
      AND EXISTS (
          SELECT 1
          FROM public.profiles AS p
          WHERE p.id = auth.uid()
            AND p.status = 'active'
            AND p.role IN ('customer', 'admin')
      )
      AND COALESCE(
          NULLIF(BTRIM(v.contact_phone_private), ''),
          NULLIF(BTRIM(v.contact_phone_public), '')
      ) IS NOT NULL
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.fn_authenticated_provider_contact(TEXT, UUID)
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_authenticated_provider_contact(TEXT, UUID)
    TO authenticated;

NOTIFY pgrst, 'reload schema';
