-- Auth users may register with email or Google before completing onboarding.
-- The previous trigger returned without inserting their profile when phone or
-- area metadata was absent, leaving valid auth accounts unable to use the app.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    meta jsonb := NEW.raw_user_meta_data;
    user_email text := COALESCE(
        NULLIF(BTRIM(NEW.email), ''),
        NULLIF(BTRIM(meta->>'email'), '')
    );
    profile_name text;
BEGIN
    profile_name := COALESCE(
        NULLIF(BTRIM(meta->>'full_name'), ''),
        NULLIF(BTRIM(meta->>'name'), ''),
        NULLIF(SPLIT_PART(user_email, '@', 1), ''),
        'নতুন ব্যবহারকারী'
    );

    INSERT INTO public.profiles (id, full_name, email, role, status, is_verified)
    VALUES (NEW.id, profile_name, user_email, 'customer', 'active', FALSE)
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Remove legacy aliases so a new auth user invokes exactly one profile trigger.
DROP TRIGGER IF EXISTS handle_new_user ON auth.users;
DROP TRIGGER IF EXISTS trg_handle_new_user ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Repair auth accounts created while the old trigger silently skipped profiles.
-- Only missing rows are inserted; existing profile data is never overwritten.
INSERT INTO public.profiles (id, full_name, email, role, status, is_verified)
SELECT
    auth_user.id,
    COALESCE(
        NULLIF(BTRIM(auth_user.raw_user_meta_data->>'full_name'), ''),
        NULLIF(BTRIM(auth_user.raw_user_meta_data->>'name'), ''),
        NULLIF(SPLIT_PART(auth_user.email, '@', 1), ''),
        'নতুন ব্যবহারকারী'
    ),
    auth_user.email,
    'customer',
    'active',
    FALSE
FROM auth.users AS auth_user
LEFT JOIN public.profiles AS profile ON profile.id = auth_user.id
WHERE profile.id IS NULL
ON CONFLICT (id) DO NOTHING;
