-- Availability is an optional filter, not a visibility gate for approved donors.
-- Only return a contact number for authenticated visitors when the donor is available.
CREATE OR REPLACE FUNCTION public.fn_public_donor_directory(
    p_blood_group TEXT DEFAULT NULL,
    p_area_id TEXT DEFAULT NULL,
    p_available_only BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    id UUID,
    public_id TEXT,
    service_code TEXT,
    user_id UUID,
    status TEXT,
    full_name TEXT,
    blood_group TEXT,
    area_id TEXT,
    gender TEXT,
    birth_year INTEGER,
    weight_kg INTEGER,
    is_available BOOLEAN,
    last_donation_date DATE,
    donation_count INTEGER,
    is_verified BOOLEAN,
    intro TEXT,
    profile_photo_url TEXT,
    show_readiness BOOLEAN,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    contact_phone TEXT
)
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT
        donor.id,
        donor.public_id,
        donor.service_code,
        donor.user_id,
        donor.status,
        donor.full_name,
        donor.blood_group,
        donor.area_id,
        donor.gender,
        donor.birth_year,
        donor.weight_kg,
        donor.is_available,
        donor.last_donation_date,
        donor.donation_count,
        donor.is_verified,
        donor.intro,
        donor.profile_photo_url,
        donor.show_readiness,
        donor.published_at,
        donor.created_at,
        donor.updated_at,
        CASE
            WHEN auth.uid() IS NOT NULL AND donor.is_available IS TRUE
                THEN donor.private_phone
            ELSE NULL
        END
    FROM public.blood_donor_profiles AS donor
    WHERE donor.status = 'approved'
      AND (p_available_only IS FALSE OR donor.is_available IS TRUE)
      AND (p_blood_group IS NULL OR p_blood_group = '' OR p_blood_group = 'all' OR donor.blood_group = p_blood_group)
      AND (p_area_id IS NULL OR p_area_id = '' OR donor.area_id = p_area_id)
    ORDER BY donor.published_at DESC NULLS LAST, donor.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.fn_public_donor_directory(TEXT, TEXT, BOOLEAN)
    TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
