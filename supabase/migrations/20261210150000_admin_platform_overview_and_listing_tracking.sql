ALTER TABLE public.site_events
    ADD COLUMN IF NOT EXISTS contact_target_verified BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.site_events'::regclass
          AND conname = 'site_events_verified_contact_shape'
    ) THEN
        ALTER TABLE public.site_events
            ADD CONSTRAINT site_events_verified_contact_shape
            CHECK (
                NOT contact_target_verified
                OR (
                    event_type = 'cta_click'
                    AND cta_type IN ('call', 'whatsapp')
                    AND category IS NOT NULL
                    AND content_id IS NOT NULL
                )
            ) NOT VALID;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_site_events_contact_listing_created
    ON public.site_events (category, content_id, created_at DESC)
    WHERE event_type = 'cta_click'
      AND cta_type IN ('call', 'whatsapp')
      AND contact_target_verified IS TRUE
      AND traffic_class IN ('guest', 'authenticated');

CREATE OR REPLACE FUNCTION public.fn_admin_platform_overview(
    p_from DATE,
    p_to DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
DECLARE
    v_from TIMESTAMPTZ;
    v_to TIMESTAMPTZ;
    v_result JSONB;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;
    IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 366 THEN
        RAISE EXCEPTION 'invalid analytics date range';
    END IF;

    v_from := p_from::TIMESTAMP AT TIME ZONE 'Asia/Dhaka';
    v_to := (p_to + 1)::TIMESTAMP AT TIME ZONE 'Asia/Dhaka';

    WITH
    service_rows AS (
        SELECT 'tolet'::TEXT AS service_key,
               COUNT(*)::BIGINT AS total,
               COUNT(*) FILTER (WHERE status = 'approved')::BIGINT AS active
        FROM public.tolet_listings
        UNION ALL
        SELECT 'home_tutor', COUNT(*)::BIGINT,
               COUNT(*) FILTER (WHERE status = 'approved')::BIGINT
        FROM public.home_tutor_profiles
        UNION ALL
        SELECT 'blood-donor', COUNT(*)::BIGINT,
               COUNT(*) FILTER (WHERE status = 'approved' AND is_available IS TRUE)::BIGINT
        FROM public.blood_donor_profiles
        UNION ALL
        SELECT
            CASE
                WHEN listing.category = 'vehicle' AND vehicle_kind = 'গাড়ি' THEN 'gari'
                WHEN listing.category = 'vehicle' AND vehicle_kind = 'অটো' THEN 'auto'
                WHEN listing.category = 'vehicle' AND vehicle_kind = 'CNG' THEN 'cng'
                ELSE listing.category
            END,
            COUNT(*)::BIGINT,
            COUNT(*) FILTER (WHERE listing.is_active IS TRUE AND listing.status = 'approved')::BIGINT
        FROM public.service_listings AS listing
        LEFT JOIN LATERAL (
            SELECT tag AS vehicle_kind
            FROM unnest(COALESCE(listing.tags, ARRAY[]::TEXT[])) AS tag
            WHERE tag IN ('গাড়ি', 'অটো', 'CNG')
            LIMIT 1
        ) AS vehicle ON TRUE
        WHERE listing.category <> 'vehicle' OR vehicle.vehicle_kind IS NOT NULL
        GROUP BY 1
    ),
    post_rows AS (
        SELECT
            COUNT(*)::BIGINT AS total,
            COUNT(*) FILTER (
                WHERE (kind = 'job' AND status = 'approved'
                       AND (deadline IS NULL OR deadline >= (NOW() AT TIME ZONE 'Asia/Dhaka')::DATE)
                      )
                   OR (kind = 'buy_sell' AND status = 'approved'
                       AND marketplace_status = 'available')
            )::BIGINT AS active,
            COUNT(*) FILTER (WHERE kind = 'job')::BIGINT AS jobs,
            COUNT(*) FILTER (WHERE kind = 'buy_sell')::BIGINT AS buy_sell,
            COUNT(*) FILTER (WHERE status = 'pending')::BIGINT AS pending
        FROM public.community_posts
        WHERE kind IN ('job', 'buy_sell')
    ),
    request_rows AS (
        SELECT 'service:' || service_slug AS service_key, status::TEXT AS status
        FROM public.service_requests
        UNION ALL
        SELECT 'tolet', status::TEXT FROM public.tolet_requests
        UNION ALL
        SELECT 'vehicle', status::TEXT FROM public.vehicle_requests
        UNION ALL
        SELECT 'blood', status::TEXT FROM public.blood_requests
    ),
    request_statuses AS (
        SELECT status, COUNT(*)::BIGINT AS total
        FROM request_rows
        GROUP BY status
    ),
    request_services AS (
        SELECT service_key, COUNT(*)::BIGINT AS total
        FROM request_rows
        GROUP BY service_key
    ),
    site_clicks AS (
        SELECT category, content_id,
               COUNT(*) FILTER (WHERE cta_type = 'call')::BIGINT AS calls,
               COUNT(*) FILTER (WHERE cta_type = 'whatsapp')::BIGINT AS whatsapp
        FROM public.site_events
        WHERE event_type = 'cta_click'
          AND cta_type IN ('call', 'whatsapp')
          AND contact_target_verified IS TRUE
          AND traffic_class IN ('guest', 'authenticated')
          AND created_at >= v_from AND created_at < v_to
        GROUP BY category, content_id
    ),
    tolet_clicks AS (
        SELECT listing_id::TEXT AS content_id,
               COUNT(*) FILTER (WHERE event_type = 'call_click')::BIGINT AS calls,
               COUNT(*) FILTER (WHERE event_type = 'whatsapp_click')::BIGINT AS whatsapp
        FROM public.tolet_listing_events
        WHERE event_type IN ('call_click', 'whatsapp_click')
          AND created_at >= v_from AND created_at < v_to
        GROUP BY listing_id
    ),
    contact_categories AS (
        SELECT COALESCE(category, 'other') AS category,
               SUM(calls)::BIGINT AS calls,
               SUM(whatsapp)::BIGINT AS whatsapp
        FROM site_clicks
        GROUP BY category
        UNION ALL
        SELECT 'tolet', COALESCE(SUM(calls), 0)::BIGINT,
               COALESCE(SUM(whatsapp), 0)::BIGINT
        FROM tolet_clicks
    ),
    listing_events AS (
        SELECT
            clicks.category,
            clicks.content_id,
            COALESCE(service.title_bn, post.title_bn, tutor.full_name, donor.full_name,
                     clicks.content_id, clicks.category, 'তালিকা') AS title,
            clicks.calls,
            clicks.whatsapp
        FROM site_clicks AS clicks
        LEFT JOIN public.service_listings AS service
          ON clicks.category = service.category
         AND clicks.content_id IN (service.id::TEXT, service.slug)
        LEFT JOIN public.community_posts AS post
          ON clicks.category = post.kind
         AND clicks.content_id = post.slug
        LEFT JOIN public.home_tutor_profiles AS tutor
          ON clicks.category = 'home-tutor'
         AND clicks.content_id = tutor.id::TEXT
        LEFT JOIN public.blood_donor_profiles AS donor
          ON clicks.category = 'blood-donor'
         AND clicks.content_id = donor.id::TEXT
        WHERE clicks.calls > 0 OR clicks.whatsapp > 0
        UNION ALL
        SELECT 'tolet', clicks.content_id,
               COALESCE(listing.title, 'To-Let তালিকা'),
               clicks.calls, clicks.whatsapp
        FROM tolet_clicks AS clicks
        LEFT JOIN public.tolet_listings AS listing
          ON listing.id::TEXT = clicks.content_id
        WHERE clicks.calls > 0 OR clicks.whatsapp > 0
    )
    SELECT JSONB_BUILD_OBJECT(
        'customers', JSONB_BUILD_OBJECT(
            'total', (SELECT COUNT(*) FROM public.profiles WHERE role = 'customer'),
            'active', (SELECT COUNT(*) FROM public.profiles WHERE role = 'customer' AND status = 'active')
        ),
        'posts', JSONB_BUILD_OBJECT(
            'total', post_rows.total,
            'active', post_rows.active,
            'inactive', GREATEST(post_rows.total - post_rows.active, 0),
            'jobs', post_rows.jobs,
            'buySell', post_rows.buy_sell,
            'pending', post_rows.pending
        ),
        'services', COALESCE((
            SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
                'key', service_key,
                'total', total,
                'active', active
            ) ORDER BY service_key)
            FROM service_rows
        ), '[]'::JSONB),
        'requests', JSONB_BUILD_OBJECT(
            'total', (SELECT COUNT(*) FROM request_rows),
            'statuses', COALESCE((
                SELECT JSONB_AGG(JSONB_BUILD_OBJECT('key', status, 'count', total) ORDER BY status)
                FROM request_statuses
            ), '[]'::JSONB),
            'services', COALESCE((
                SELECT JSONB_AGG(JSONB_BUILD_OBJECT('key', service_key, 'count', total) ORDER BY service_key)
                FROM request_services
            ), '[]'::JSONB)
        ),
        'contacts', JSONB_BUILD_OBJECT(
            'calls', COALESCE((SELECT SUM(calls) FROM contact_categories), 0),
            'whatsapp', COALESCE((SELECT SUM(whatsapp) FROM contact_categories), 0),
            'categories', COALESCE((
                SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
                    'key', category,
                    'calls', calls,
                    'whatsapp', whatsapp
                ) ORDER BY category)
                FROM contact_categories
            ), '[]'::JSONB),
            'listings', COALESCE((
                SELECT JSONB_AGG(JSONB_BUILD_OBJECT(
                    'category', category,
                    'contentId', content_id,
                    'title', title,
                    'calls', calls,
                    'whatsapp', whatsapp
                ) ORDER BY calls + whatsapp DESC, title)
                FROM (
                    SELECT * FROM listing_events
                    ORDER BY calls + whatsapp DESC, title
                    LIMIT 25
                ) AS top_listing_events
            ), '[]'::JSONB)
        )
    )
    INTO v_result
    FROM post_rows;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_admin_platform_overview(DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_platform_overview(DATE, DATE) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_admin_listing_contact_stats(p_category TEXT DEFAULT NULL)
RETURNS TABLE (
    category TEXT,
    content_id TEXT,
    call_clicks BIGINT,
    whatsapp_clicks BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT event.category, event.content_id,
           COUNT(*) FILTER (WHERE event.cta_type = 'call')::BIGINT,
           COUNT(*) FILTER (WHERE event.cta_type = 'whatsapp')::BIGINT
    FROM public.site_events AS event
    WHERE event.event_type = 'cta_click'
      AND event.cta_type IN ('call', 'whatsapp')
      AND event.contact_target_verified IS TRUE
      AND event.traffic_class IN ('guest', 'authenticated')
      AND (p_category IS NULL OR event.category = p_category)
    GROUP BY event.category, event.content_id;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_admin_listing_contact_stats(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_listing_contact_stats(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_my_content_engagement()
RETURNS TABLE (
    content_type TEXT,
    content_id TEXT,
    view_count BIGINT,
    call_clicks BIGINT,
    whatsapp_clicks BIGINT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    WITH owned_content AS (
        SELECT 'post'::TEXT AS kind, p.slug, p.kind::TEXT AS category,
               'post'::TEXT AS route_kind, p.slug AS legacy_id
        FROM public.community_posts p
        WHERE p.author_id = auth.uid()
          AND p.kind IN ('job', 'buy_sell')

        UNION ALL

        SELECT 'service'::TEXT, s.slug, s.category::TEXT, 'directory'::TEXT, s.id::TEXT
        FROM public.service_listings s
        WHERE s.owner_id = auth.uid()

        UNION ALL

        SELECT 'profile'::TEXT, t.id::TEXT, 'home-tutor'::TEXT, 'directory'::TEXT, NULL::TEXT
        FROM public.home_tutor_profiles t
        WHERE t.user_id = auth.uid()

        UNION ALL

        SELECT 'profile'::TEXT, d.id::TEXT, 'blood-donor'::TEXT, 'directory'::TEXT, NULL::TEXT
        FROM public.blood_donor_profiles d
        WHERE d.user_id = auth.uid()
    )
    SELECT
        owned.kind,
        owned.slug,
        COUNT(*) FILTER (WHERE event.event_type = 'page_view')::BIGINT,
        COUNT(*) FILTER (WHERE event.event_type = 'cta_click' AND event.cta_type = 'call')::BIGINT,
        COUNT(*) FILTER (WHERE event.event_type = 'cta_click' AND event.cta_type = 'whatsapp')::BIGINT
    FROM owned_content AS owned
    LEFT JOIN public.site_events AS event
      ON event.category = owned.category
     AND event.route_kind = owned.route_kind
     AND event.traffic_class IN ('guest', 'authenticated')
     AND (
         event.content_id = owned.slug
         OR event.content_id = owned.legacy_id
     )
     AND (
         event.event_type = 'page_view'
        OR (
            event.event_type = 'cta_click'
            AND event.cta_type IN ('call', 'whatsapp')
            AND event.contact_target_verified IS TRUE
        )
     )
    GROUP BY owned.kind, owned.slug;
$$;

REVOKE ALL ON FUNCTION public.fn_my_content_engagement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_my_content_engagement() TO authenticated;

NOTIFY pgrst, 'reload schema';
