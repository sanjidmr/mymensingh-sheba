-- Add public worker profiles to the shared customer/admin service-listing flow.
ALTER TABLE public.service_listings
    DROP CONSTRAINT IF EXISTS service_listings_category_check;

ALTER TABLE public.service_listings
    ADD CONSTRAINT service_listings_category_check
    CHECK (category IN (
        'coaching', 'wifi', 'bus', 'vehicle', 'electrician', 'plumber',
        'ac_repair', 'fridge_repair', 'home_moving', 'worker'
    ));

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

    IF NEW.category = 'worker'
       AND char_length(BTRIM(COALESCE(NEW.subtitle_bn, ''))) NOT BETWEEN 2 AND 240 THEN
        RAISE EXCEPTION 'a worker occupation between 2 and 240 characters is required';
    END IF;

    IF auth.uid() IS NULL OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF NEW.category NOT IN (
        'coaching', 'wifi', 'vehicle', 'electrician', 'plumber', 'ac_repair',
        'fridge_repair', 'home_moving', 'worker'
    ) THEN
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

    IF NEW.category IN (
        'vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair',
        'home_moving', 'worker'
    ) THEN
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
        WHEN 'worker' THEN 'কর্মী'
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
          p_category IN ('electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving', 'worker')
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
          'fridge_repair', 'home_moving', 'worker'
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
