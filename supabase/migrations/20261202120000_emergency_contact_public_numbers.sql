-- An active contact is explicitly published by an administrator. Keep legacy
-- active numbers visible even when they predate the verification-note field.
DROP POLICY IF EXISTS "Active emergency contacts are public"
    ON public.emergency_contacts;

CREATE POLICY "Active emergency contacts are public"
    ON public.emergency_contacts FOR SELECT
    TO anon, authenticated
    USING (
        is_active = TRUE
        AND NULLIF(BTRIM(phone), '') IS NOT NULL
    );
