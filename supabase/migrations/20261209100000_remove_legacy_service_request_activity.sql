-- Keep To-Let and blood-request activity in the admin feed, but retire the
-- legacy service and vehicle request queues from that dashboard surface.
CREATE OR REPLACE FUNCTION public.get_admin_recent_activity(p_limit INT DEFAULT 12)
RETURNS TABLE (
    id          TEXT,
    occurred_at TIMESTAMPTZ,
    category    TEXT,
    action      TEXT,
    title       TEXT,
    detail      TEXT,
    href        TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    WITH feed AS (
        SELECT 'cp-new-' || p.id::text AS id, p.created_at AS occurred_at,
               'post'::TEXT AS category, 'submitted'::TEXT AS action,
               p.title_bn AS title,
               COALESCE(
                   CASE p.kind
                       WHEN 'news' THEN 'খবর'
                       WHEN 'job' THEN 'চাকরির বিজ্ঞাপন'
                       WHEN 'buy_sell' THEN 'কেনাবেচা'
                   END, p.kind
               ) || ' — অনুমোদনের অপেক্ষায়' AS detail,
               '/admin/posts'::TEXT AS href
        FROM public.community_posts p
        WHERE p.status = 'pending'

        UNION ALL
        SELECT 'cp-app-' || p.id::text, p.updated_at, 'post', 'approved',
               p.title_bn, 'সর্বজনীনভাবে প্রকাশ করা হয়েছে', '/admin/posts'
        FROM public.community_posts p
        WHERE p.status = 'approved' AND p.published_at IS NOT NULL

        UNION ALL
        SELECT 'cp-rej-' || p.id::text, p.updated_at, 'post', 'rejected',
               p.title_bn, 'প্রকাশ করা হয়নি', '/admin/posts'
        FROM public.community_posts p
        WHERE p.status = 'rejected'

        UNION ALL
        SELECT 'tr-' || r.id::text, r.created_at, 'request', 'submitted',
               'বাসা ভাড়া সংক্রান্ত অনুসন্ধান',
               COALESCE(NULLIF(r.customer_name, ''), 'অজানা') || ' — ' || COALESCE(r.status, 'submitted'),
               '/admin/tolet-requests'
        FROM public.tolet_requests r

        UNION ALL
        SELECT 'br-' || r.id::text, r.created_at, 'request', 'submitted',
               'রক্ত রিকোয়েস্ট',
               COALESCE(r.blood_group, '') || ' — ' || COALESCE(r.patient_name, 'অজানা'),
               '/admin/blood'
        FROM public.blood_requests r

        UNION ALL
        SELECT 'cm-' || m.id::text, m.created_at, 'message', 'submitted',
               m.name, COALESCE(m.subject, '') || ' — ' || left(m.message, 90),
               '/admin/messages'
        FROM public.contact_messages m

        UNION ALL
        SELECT 'rp-l-' || r.id::text, r.created_at, 'report', 'submitted',
               COALESCE(r.reason, 'রিপোর্ট'), 'বাসা ভাড়া বিজ্ঞাপন', '/admin/reports'
        FROM public.listing_reports r WHERE r.status = 'open'
        UNION ALL
        SELECT 'rp-s-' || r.id::text, r.created_at, 'report', 'submitted',
               COALESCE(r.reason, 'রিপোর্ট'), 'কর্মী প্রোফাইল', '/admin/reports'
        FROM public.staff_profile_reports r WHERE r.status = 'open'
        UNION ALL
        SELECT 'rp-t-' || r.id::text, r.created_at, 'report', 'submitted',
               COALESCE(r.reason, 'রিপোর্ট'), 'গৃহ শিক্ষক প্রোফাইল', '/admin/reports'
        FROM public.tutor_reports r WHERE r.status = 'open'
        UNION ALL
        SELECT 'rp-b-' || r.id::text, r.created_at, 'report', 'submitted',
               COALESCE(r.reason, 'রিপোর্ট'), 'রক্তদাতা প্রোফাইল', '/admin/reports'
        FROM public.blood_donor_reports r WHERE r.status = 'open'
        UNION ALL
        SELECT 'rp-c-' || r.id::text, r.created_at, 'report', 'submitted',
               COALESCE(r.reason, 'রিপোর্ট'), 'কেনাবেচা/খবর/চাকরি পোস্ট', '/admin/reports'
        FROM public.community_post_reports r WHERE r.status = 'open'

        UNION ALL
        SELECT 'pf-' || u.id::text, u.created_at, 'user', 'registered',
               COALESCE(NULLIF(u.full_name, ''), u.phone, 'নতুন ব্যবহারকারী'),
               'নতুন অ্যাকাউন্ট তৈরি হয়েছে', '/admin/users'
        FROM public.profiles u
    )
    SELECT f.id, f.occurred_at, f.category, f.action, f.title, f.detail, f.href
    FROM feed f
    WHERE public.is_admin()
    ORDER BY f.occurred_at DESC NULLS LAST
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 12), 50));
$$;

REVOKE ALL ON FUNCTION public.get_admin_recent_activity(INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_recent_activity(INT) TO authenticated;

ALTER TABLE public.site_events
    DROP CONSTRAINT IF EXISTS site_events_cta_vocabulary;

-- Preserve historical analytics rows while enforcing the retired vocabulary on new writes.
ALTER TABLE public.site_events
    ADD CONSTRAINT site_events_cta_vocabulary CHECK (
        (event_type IN ('page_view', 'session_start') AND cta_type IS NULL)
        OR (event_type = 'cta_click' AND cta_type IN (
            'call', 'whatsapp', 'contact_request', 'tutor_contact', 'apply', 'other'
        ))
        OR (event_type = 'form_submit' AND cta_type IN (
            'tutor_request', 'buy_sell_request', 'contact_message'
        ))
    ) NOT VALID;

DO $$
DECLARE
    function_definition TEXT;
    updated_definition TEXT;
BEGIN
    SELECT pg_get_functiondef('public.enqueue_admin_telegram_outbox_event()'::regprocedure)
      INTO function_definition;
    updated_definition := replace(
        function_definition,
        'v_admin_path := ''/admin/requests'';',
        'v_admin_path := ''/admin/notifications'';'
    );
    IF updated_definition = function_definition
       AND position('v_admin_path := ''/admin/notifications'';' IN function_definition) = 0 THEN
        RAISE EXCEPTION 'Could not retire the legacy service-request email destination';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;

    SELECT pg_get_functiondef('public.enqueue_admin_telegram_event()'::regprocedure)
      INTO function_definition;
    updated_definition := replace(
        function_definition,
        'admin_path := ''/admin/requests/'' || event_id::TEXT;',
        'admin_path := ''/admin/notifications'';'
    );
    IF updated_definition = function_definition
       AND position('admin_path := ''/admin/notifications'';' IN function_definition) = 0 THEN
        RAISE EXCEPTION 'Could not retire the legacy service-request Telegram destination';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;

    SELECT pg_get_functiondef('public.enqueue_non_new_service_request_admin_telegram()'::regprocedure)
      INTO function_definition;
    updated_definition := replace(
        function_definition,
        '''admin_path'', ''/admin/requests/'' || NEW.id::TEXT',
        '''admin_path'', ''/admin/notifications'''
    );
    IF updated_definition = function_definition
       AND position('''admin_path'', ''/admin/notifications''' IN function_definition) = 0 THEN
        RAISE EXCEPTION 'Could not retire the legacy service-request status destination';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;
END;
$$;
