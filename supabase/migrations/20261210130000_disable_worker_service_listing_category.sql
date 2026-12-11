-- Retire the standalone worker service-listing category without deleting any
-- rows created during the previous rollout.
ALTER TABLE public.service_listings
    DROP CONSTRAINT IF EXISTS service_listings_category_check;

ALTER TABLE public.service_listings
    ADD CONSTRAINT service_listings_category_check
    CHECK (category IN (
        'coaching', 'wifi', 'bus', 'vehicle', 'electrician', 'plumber',
        'ac_repair', 'fridge_repair', 'home_moving'
    )) NOT VALID;

DROP POLICY IF EXISTS "Active service listings are public" ON public.service_listings;
CREATE POLICY "Active service listings are public"
    ON public.service_listings FOR SELECT
    TO anon, authenticated
    USING (
        is_active = TRUE
        AND category <> 'worker'
        AND (category <> 'vehicle' OR tags @> ARRAY['গাড়ি']::TEXT[])
    );

CREATE OR REPLACE FUNCTION public.fn_authenticated_service_listing_contact(
    p_category TEXT,
    p_slug TEXT
)
RETURNS TABLE (contact_phone_public TEXT)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN p_category = 'vehicle' THEN COALESCE(listing.contact_phone_public, listing.contact_phone_private)
        ELSE listing.contact_phone_public
    END
    FROM public.service_listings AS listing
    WHERE (
          p_category IN ('electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving')
          OR EXISTS (
              SELECT 1
              FROM public.profiles AS profile
              WHERE profile.id = auth.uid()
                AND profile.status = 'active'
                AND profile.role IN ('customer', 'admin')
          )
      )
      AND p_category IN (
          'coaching', 'wifi', 'vehicle', 'electrician', 'plumber', 'ac_repair',
          'fridge_repair', 'home_moving'
      )
      AND listing.category = p_category
      AND listing.slug = p_slug
      AND listing.is_active IS TRUE
      AND listing.status = 'approved'
      AND NULLIF(BTRIM(CASE
          WHEN p_category = 'vehicle' THEN COALESCE(listing.contact_phone_public, listing.contact_phone_private)
          ELSE listing.contact_phone_public
      END), '') IS NOT NULL
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.fn_authenticated_service_listing_contact(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_authenticated_service_listing_contact(TEXT, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
