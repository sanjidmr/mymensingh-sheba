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
        SELECT 'post'::TEXT AS kind, p.slug, p.kind::TEXT AS category, 'post'::TEXT AS route_kind
        FROM public.community_posts p
        WHERE p.author_id = auth.uid()
          AND p.kind IN ('job', 'buy_sell')

        UNION ALL

        SELECT 'service'::TEXT, s.slug, s.category::TEXT, 'directory'::TEXT
        FROM public.service_listings s
        WHERE s.owner_id = auth.uid()
          AND s.category IN ('wifi', 'coaching')
    )
    SELECT
        owned.kind,
        owned.slug,
        COUNT(*) FILTER (
            WHERE e.event_type = 'page_view'
        )::BIGINT,
        COUNT(*) FILTER (
            WHERE e.event_type = 'cta_click' AND e.cta_type = 'call'
        )::BIGINT,
        COUNT(*) FILTER (
            WHERE e.event_type = 'cta_click' AND e.cta_type = 'whatsapp'
        )::BIGINT
    FROM owned_content owned
    LEFT JOIN public.site_events e
      ON e.content_id = owned.slug
     AND e.category = owned.category
     AND e.route_kind = owned.route_kind
     AND e.traffic_class IN ('guest', 'authenticated')
     AND (
         e.event_type = 'page_view'
         OR (e.event_type = 'cta_click' AND e.cta_type IN ('call', 'whatsapp'))
     )
    GROUP BY owned.kind, owned.slug;
$$;

REVOKE ALL ON FUNCTION public.fn_my_content_engagement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_my_content_engagement() TO authenticated;
