-- Align customer vehicle listing validation with the vehicle-specific forms.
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

    IF NEW.category NOT IN (
        'coaching', 'wifi', 'vehicle', 'electrician', 'plumber', 'ac_repair',
        'fridge_repair', 'home_moving'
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
        'vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'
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

        IF cardinality(COALESCE(NEW.photos, ARRAY[]::TEXT[])) >
           CASE WHEN NEW.category = 'vehicle' THEN 10 ELSE 4 END THEN
            RAISE EXCEPTION 'too many listing images';
        END IF;

        IF NEW.experience_years IS NOT NULL AND NEW.experience_years NOT BETWEEN 0 AND 80 THEN
            RAISE EXCEPTION 'experience years must be between 0 and 80';
        END IF;

        IF NEW.category = 'vehicle' AND NEW.tags @> ARRAY['গাড়ি']::TEXT[] AND (
            NULLIF(BTRIM(NEW.model_name_bn), '') IS NULL
            OR char_length(BTRIM(NEW.model_name_bn)) > 160
            OR NEW.seat_count IS NULL
            OR NEW.seat_count NOT BETWEEN 1 AND 100
            OR NULLIF(BTRIM(NEW.image_url), '') IS NULL
            OR NULLIF(BTRIM(NEW.operator_bn), '') IS NULL
            OR NULLIF(BTRIM(NEW.description_bn), '') IS NULL
        ) THEN
            RAISE EXCEPTION 'car model, seat count, image, contact name and details are required';
        END IF;

        IF NEW.category = 'vehicle'
           AND (NEW.tags @> ARRAY['অটো']::TEXT[] OR NEW.tags @> ARRAY['CNG']::TEXT[])
           AND char_length(BTRIM(COALESCE(NEW.driver_name_bn, ''))) NOT BETWEEN 2 AND 120 THEN
            RAISE EXCEPTION 'a driver name between 2 and 120 characters is required';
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
