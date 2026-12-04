CREATE TABLE IF NOT EXISTS public.admin_queue_badge_seen (
    admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    badge_key TEXT NOT NULL CHECK (badge_key IN ('requests', 'approvals')),
    seen_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (admin_id, badge_key)
);

ALTER TABLE public.admin_queue_badge_seen ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_queue_badge_seen FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_admin_queue_badge_cursors()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
    IF public.is_admin() IS NOT TRUE THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;

    RETURN JSONB_BUILD_OBJECT(
        'requests', (
            SELECT s.seen_at
            FROM public.admin_queue_badge_seen s
            WHERE s.admin_id = auth.uid()
              AND s.badge_key = 'requests'
        ),
        'approvals', (
            SELECT s.seen_at
            FROM public.admin_queue_badge_seen s
            WHERE s.admin_id = auth.uid()
              AND s.badge_key = 'approvals'
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_admin_mark_queue_badge_seen(p_badge_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF public.is_admin() IS NOT TRUE THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;
    IF p_badge_key IS NULL OR p_badge_key NOT IN ('requests', 'approvals') THEN
        RETURN FALSE;
    END IF;

    INSERT INTO public.admin_queue_badge_seen (admin_id, badge_key, seen_at)
    VALUES (auth.uid(), p_badge_key, clock_timestamp())
    ON CONFLICT (admin_id, badge_key)
    DO UPDATE SET seen_at = EXCLUDED.seen_at;

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_admin_queue_badge_cursors() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_admin_mark_queue_badge_seen(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_queue_badge_cursors() TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_admin_mark_queue_badge_seen(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
