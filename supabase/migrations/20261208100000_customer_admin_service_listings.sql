-- Extend the shared listing catalog to customer-posted vehicle and local
-- service-provider listings. Customer submissions remain subject to moderation.

ALTER TABLE public.service_listings
    DROP CONSTRAINT IF EXISTS service_listings_category_check;

ALTER TABLE public.service_listings
    ADD CONSTRAINT service_listings_category_check
    CHECK (category IN ('coaching', 'wifi', 'bus', 'vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'));

ALTER TABLE public.service_listings
    ADD COLUMN IF NOT EXISTS experience_years INTEGER
    CHECK (experience_years IS NULL OR experience_years BETWEEN 0 AND 80);

-- A shared phone column cannot be safely exposed through direct table reads:
-- vehicle numbers are released only by the authenticated contact RPC.
REVOKE SELECT (contact_phone_public)
    ON public.service_listings FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.service_listings_guard_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    phone_digits TEXT;
BEGIN
    IF NEW.category = 'coaching' THEN
        IF NEW.coaching_category IS NULL
           OR NEW.coaching_category NOT IN ('class_1_8', 'ssc', 'hsc', 'bba', 'admission')
           OR cardinality(COALESCE(NEW.area_ids, ARRAY[]::TEXT[])) = 0 THEN
            RAISE EXCEPTION 'a valid coaching category and service area are required';
        END IF;
    END IF;

    IF auth.uid() IS NULL OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF NEW.category NOT IN ('coaching', 'wifi', 'vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving') THEN
        RAISE EXCEPTION 'customers may not create listings in this category';
    END IF;

    IF char_length(BTRIM(COALESCE(NEW.title_bn, ''))) < 2
       OR char_length(BTRIM(COALESCE(NEW.title_bn, ''))) > 160 THEN
        RAISE EXCEPTION 'a listing name between 2 and 160 characters is required';
    END IF;

    IF TG_OP = 'INSERT' THEN
        NEW.owner_id := auth.uid();
    ELSE
        NEW.owner_id := OLD.owner_id;
        NEW.category := OLD.category;
        NEW.slug := OLD.slug;
    END IF;

    IF NEW.category = 'vehicle' AND NOT (
        NEW.tags @> ARRAY['গাড়ি']::TEXT[]
        OR NEW.tags @> ARRAY['অটো']::TEXT[]
        OR NEW.tags @> ARRAY['CNG']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'vehicle listings must select গাড়ি, অটো or CNG';
    END IF;

    IF NEW.category IN ('vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving') THEN
        phone_digits := regexp_replace(
            translate(COALESCE(NEW.contact_phone_public, ''), '০১২৩৪৫৬৭৮৯', '0123456789'),
            '[^0-9]', '', 'g'
        );
        IF phone_digits ~ '^008801[3-9][0-9]{8}$' THEN
            phone_digits := substring(phone_digits FROM 3);
        END IF;
        IF phone_digits ~ '^8801[3-9][0-9]{8}$' THEN
            phone_digits := '0' || substring(phone_digits FROM 4);
        END IF;
        IF phone_digits !~ '^01[3-9][0-9]{8}$' THEN
            RAISE EXCEPTION 'a valid Bangladesh mobile number is required';
        END IF;
        NEW.contact_phone_public := phone_digits;
        IF cardinality(COALESCE(NEW.photos, ARRAY[]::TEXT[])) > CASE WHEN NEW.category = 'vehicle' THEN 10 ELSE 4 END THEN
            RAISE EXCEPTION 'too many listing images';
        END IF;
        IF NEW.experience_years IS NOT NULL AND NEW.experience_years NOT BETWEEN 0 AND 80 THEN
            RAISE EXCEPTION 'experience years must be between 0 and 80';
        END IF;
        IF NEW.category = 'vehicle'
           AND (cardinality(COALESCE(NEW.area_ids, ARRAY[]::TEXT[])) = 0
                AND NULLIF(BTRIM(NEW.address_bn), '') IS NULL
                OR NULLIF(BTRIM(NEW.image_url), '') IS NULL
                OR NULLIF(BTRIM(NEW.operator_bn), '') IS NULL
                OR NULLIF(BTRIM(NEW.description_bn), '') IS NULL) THEN
            RAISE EXCEPTION 'vehicle details, image, location and contact name are required';
        END IF;
    END IF;

    NEW.status := CASE WHEN NEW.status = 'draft' THEN 'draft' ELSE 'pending' END;
    NEW.rejection_reason := NULL;
    NEW.published_at := NULL;
    NEW.is_featured := FALSE;
    NEW.contact_phone_private := NULL;
    NEW.is_active := TRUE;
    RETURN NEW;
END;
$$;

-- A customer can publish multiple listings within each service category.
CREATE INDEX IF NOT EXISTS idx_service_listings_owner_category_created
    ON public.service_listings (owner_id, category, created_at DESC);

CREATE OR REPLACE FUNCTION public.notif_service_listing_inserted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    cat_label TEXT;
BEGIN
    IF NEW.owner_id IS NULL OR NEW.status <> 'pending' THEN
        RETURN NEW;
    END IF;
    cat_label := CASE NEW.category
        WHEN 'coaching' THEN 'কোচিং সেন্টার'
        WHEN 'wifi' THEN 'WiFi প্রদানকারী'
        WHEN 'vehicle' THEN 'যানবাহন'
        WHEN 'electrician' THEN 'ইলেকট্রিশিয়ান'
        WHEN 'plumber' THEN 'প্লাম্বার'
        WHEN 'ac_repair' THEN 'AC মেরামত'
        WHEN 'fridge_repair' THEN 'ফ্রিজ মেরামত'
        WHEN 'home_moving' THEN 'বাসা পাল্টানো'
        ELSE 'সেবা তালিকা'
    END;
    INSERT INTO public.notifications (user_id, target_role, title, body, type, related_type, related_id)
    VALUES (NULL, 'admin', 'নতুন ' || cat_label, NEW.title_bn || ' — অনুমোদনের জন্য অপেক্ষমাণ।',
            'info', 'service_listing', NEW.id::text);
    RETURN NEW;
END;
$$;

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
      AND p_category IN ('coaching', 'wifi', 'vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving')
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

-- Move the active legacy provider directory into the shared listing catalog.
-- Keep staff_profiles intact for historical references and audit.
WITH legacy AS (
    SELECT
        s.*,
        regexp_replace(
            translate(COALESCE(s.phone_private, ''), '০১২৩৪৫৬৭৮৯', '0123456789'),
            '[^0-9]', '', 'g'
        ) AS phone_digits
    FROM public.staff_profiles AS s
    WHERE s.service_slug IN ('electrician', 'plumber', 'ac-fridge', 'auto', 'cng', 'home-moving')
),
normalized AS (
    SELECT
        legacy.*,
        CASE
            WHEN phone_digits ~ '^008801[3-9][0-9]{8}$' THEN substring(phone_digits FROM 3)
            WHEN phone_digits ~ '^8801[3-9][0-9]{8}$' THEN '0' || substring(phone_digits FROM 4)
            WHEN phone_digits ~ '^01[3-9][0-9]{8}$' THEN phone_digits
            ELSE NULL
        END AS public_phone
    FROM legacy
),
mapped AS (
    SELECT
        id,
        CASE service_slug
            WHEN 'electrician' THEN 'electrician'
            WHEN 'plumber' THEN 'plumber'
            WHEN 'ac-fridge' THEN 'ac_repair'
            WHEN 'auto' THEN 'vehicle'
            WHEN 'cng' THEN 'vehicle'
            WHEN 'home-moving' THEN 'home_moving'
        END AS listing_category,
        CASE service_slug
            WHEN 'auto' THEN 'অটো'
            WHEN 'cng' THEN 'CNG'
            ELSE NULL
        END AS vehicle_kind,
        name_bn,
        title_bn,
        image_url,
        areas,
        work_types,
        experience_years,
        availability,
        rate_label,
        about_bn,
        public_phone,
        is_active,
        is_verified,
        created_at,
        updated_at
    FROM normalized
)
INSERT INTO public.service_listings (
    id, category, slug, title_bn, subtitle_bn, summary_bn, description_bn,
    image_url, area_ids, tags, photos, operator_bn, available_time_bn,
    contact_phone_public, experience_years, is_active, is_featured, status,
    published_at, created_at, updated_at
)
SELECT
    id,
    listing_category,
    'legacy-staff-' || replace(id::TEXT, '-', ''),
    name_bn,
    title_bn,
    left(title_bn, 200),
    about_bn,
    image_url,
    COALESCE(areas, ARRAY[]::TEXT[]),
    CASE
        WHEN vehicle_kind IS NOT NULL THEN ARRAY[vehicle_kind]
        ELSE COALESCE(work_types, ARRAY[]::TEXT[])
    END,
    CASE WHEN NULLIF(BTRIM(image_url), '') IS NULL THEN ARRAY[]::TEXT[] ELSE ARRAY[image_url] END,
    CASE WHEN listing_category = 'vehicle' THEN name_bn ELSE NULL END,
    CASE availability
        WHEN 'available' THEN 'প্রস্তুত'
        WHEN 'limited' THEN 'সীমিত সময়ে'
        WHEN 'busy' THEN 'এই মুহূর্তে ব্যস্ত'
        ELSE NULL
    END,
    public_phone,
    experience_years,
    is_active,
    FALSE,
    'approved',
    created_at,
    created_at,
    updated_at
FROM mapped
ON CONFLICT (category, slug) DO NOTHING;

DROP POLICY IF EXISTS "Customers upload own service listing images" ON storage.objects;
CREATE POLICY "Customers upload own service listing images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'listings'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
    AND (storage.foldername(name))[2] = 'service-listings'
);

DROP POLICY IF EXISTS "Customers delete own service listing images" ON storage.objects;
CREATE POLICY "Customers delete own service listing images"
ON storage.objects FOR DELETE TO authenticated
USING (
    bucket_id = 'listings'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
    AND (storage.foldername(name))[2] = 'service-listings'
);

NOTIFY pgrst, 'reload schema';
