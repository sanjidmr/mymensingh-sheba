CREATE OR REPLACE FUNCTION public.fn_record_active_visitor_v2(
    p_visitor_id TEXT,
    p_traffic_class TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF p_visitor_id IS NULL OR p_visitor_id !~ '^[A-Za-z0-9_-]{6,80}$' THEN
        RAISE EXCEPTION 'invalid visitor id';
    END IF;
    IF p_traffic_class IS NULL
       OR p_traffic_class NOT IN ('guest', 'authenticated', 'internal', 'bot', 'unidentified', 'legacy') THEN
        RAISE EXCEPTION 'invalid analytics traffic class';
    END IF;

    INSERT INTO public.site_active_visitors (visitor_id, traffic_class, last_seen_at)
    VALUES (p_visitor_id, p_traffic_class, NOW())
    ON CONFLICT (visitor_id) DO UPDATE
       SET traffic_class = EXCLUDED.traffic_class,
           last_seen_at = EXCLUDED.last_seen_at
     WHERE public.site_active_visitors.last_seen_at < NOW() - INTERVAL '20 seconds';
END;
$$;

REVOKE ALL ON FUNCTION public.fn_record_active_visitor_v2(TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_record_active_visitor_v2(TEXT, TEXT)
    TO service_role;
