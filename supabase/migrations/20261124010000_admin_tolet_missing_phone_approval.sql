CREATE OR REPLACE FUNCTION public.validate_tolet_listing_contact_phone()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  normalized_phone TEXT;
BEGIN
  normalized_phone := public.normalize_bd_mobile(NEW.contact_phone);

  IF auth.uid() IS NOT NULL AND public.is_admin() THEN
    IF NEW.status = 'approved' AND normalized_phone IS NULL THEN
      NEW.contact_phone := NULL;
      NEW.needs_phone := FALSE;
      RETURN NEW;
    END IF;
  ELSE
    NEW.needs_phone := FALSE;
  END IF;

  IF normalized_phone IS NULL THEN
    IF NEW.needs_phone IS TRUE AND NEW.status <> 'approved' AND auth.uid() IS NULL THEN
      NEW.contact_phone := NULL;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      CONSTRAINT = 'tolet_listings_contact_phone_required',
      MESSAGE = 'ফোন নম্বর দেওয়া বাধ্যতামূলক। সঠিক বাংলাদেশি মোবাইল নম্বর দিন।';
  END IF;

  NEW.contact_phone := normalized_phone;
  NEW.needs_phone := FALSE;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tolet_listing_validate_contact_phone
  ON public.tolet_listings;
CREATE TRIGGER trg_tolet_listing_validate_contact_phone
BEFORE INSERT OR UPDATE OF contact_phone, status, needs_phone
ON public.tolet_listings
FOR EACH ROW
EXECUTE FUNCTION public.validate_tolet_listing_contact_phone();

ALTER TABLE public.tolet_listings
  DROP CONSTRAINT IF EXISTS tolet_listings_contact_phone_required;
ALTER TABLE public.tolet_listings
  ADD CONSTRAINT tolet_listings_contact_phone_required
  CHECK (
    status = 'approved'
    OR (needs_phone IS TRUE AND status <> 'approved')
    OR public.normalize_bd_mobile(contact_phone) IS NOT NULL
  );

NOTIFY pgrst, 'reload schema';
