CREATE TABLE IF NOT EXISTS public.admin_notification_reads (
    admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (admin_id, notification_id)
);

CREATE INDEX IF NOT EXISTS idx_admin_notification_reads_notification
    ON public.admin_notification_reads (notification_id);

ALTER TABLE public.admin_notification_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_notification_reads FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.admin_notification_reads TO authenticated;

DROP POLICY IF EXISTS "Admins read own notification read states"
    ON public.admin_notification_reads;
CREATE POLICY "Admins read own notification read states"
    ON public.admin_notification_reads FOR SELECT
    USING (admin_id = auth.uid() AND public.is_admin());

DROP POLICY IF EXISTS "Admins create own notification read states"
    ON public.admin_notification_reads;
CREATE POLICY "Admins create own notification read states"
    ON public.admin_notification_reads FOR INSERT
    WITH CHECK (admin_id = auth.uid() AND public.is_admin());

CREATE OR REPLACE FUNCTION public.fn_admin_notifications_page(
    p_page INTEGER,
    p_page_size INTEGER,
    p_status TEXT DEFAULT NULL,
    p_category TEXT DEFAULT NULL,
    p_search TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
DECLARE
    v_total BIGINT;
    v_rows JSONB;
BEGIN
    IF public.is_admin() IS NOT TRUE THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;
    IF p_page IS NULL OR p_page < 1 OR p_page > 1000000
       OR p_page_size IS NULL OR p_page_size < 1 OR p_page_size > 100 THEN
        RAISE EXCEPTION 'invalid notification page';
    END IF;
    IF p_status IS NOT NULL AND p_status NOT IN ('read', 'unread') THEN
        RAISE EXCEPTION 'invalid notification status';
    END IF;

    WITH computed AS (
        SELECT
            n.id,
            n.title,
            n.body,
            n.type,
            n.related_type,
            n.related_id,
            n.created_at,
            (
                n.is_read OR EXISTS (
                    SELECT 1
                    FROM public.admin_notification_reads r
                    WHERE r.admin_id = auth.uid()
                      AND r.notification_id = n.id
                )
            ) AS is_read
        FROM public.notifications n
        WHERE n.target_role = 'admin'
          AND (p_category IS NULL OR n.related_type = p_category)
          AND (
              p_search IS NULL
              OR n.title ILIKE '%' || p_search || '%'
              OR n.body ILIKE '%' || p_search || '%'
          )
    ),
    filtered AS (
        SELECT *
        FROM computed
        WHERE p_status IS NULL
           OR (p_status = 'read' AND is_read)
           OR (p_status = 'unread' AND NOT is_read)
    )
    SELECT COUNT(*) INTO v_total FROM filtered;

    WITH computed AS (
        SELECT
            n.id,
            n.title,
            n.body,
            n.type,
            n.related_type,
            n.related_id,
            n.created_at,
            (
                n.is_read OR EXISTS (
                    SELECT 1
                    FROM public.admin_notification_reads r
                    WHERE r.admin_id = auth.uid()
                      AND r.notification_id = n.id
                )
            ) AS is_read
        FROM public.notifications n
        WHERE n.target_role = 'admin'
          AND (p_category IS NULL OR n.related_type = p_category)
          AND (
              p_search IS NULL
              OR n.title ILIKE '%' || p_search || '%'
              OR n.body ILIKE '%' || p_search || '%'
          )
    ),
    filtered AS (
        SELECT *
        FROM computed
        WHERE p_status IS NULL
           OR (p_status = 'read' AND is_read)
           OR (p_status = 'unread' AND NOT is_read)
    )
    SELECT COALESCE(
        JSONB_AGG(TO_JSONB(page_rows) ORDER BY page_rows.created_at DESC),
        '[]'::JSONB
    )
    INTO v_rows
    FROM (
        SELECT *
        FROM filtered
        ORDER BY created_at DESC
        OFFSET (p_page - 1) * p_page_size
        LIMIT p_page_size
    ) page_rows;

    RETURN JSONB_BUILD_OBJECT('rows', v_rows, 'total', v_total);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_admin_unread_notification_count()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
BEGIN
    IF public.is_admin() IS NOT TRUE THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;
    RETURN (
        SELECT COUNT(*)
        FROM public.notifications n
        WHERE n.target_role = 'admin'
          AND NOT n.is_read
          AND NOT EXISTS (
              SELECT 1
              FROM public.admin_notification_reads r
              WHERE r.admin_id = auth.uid()
                AND r.notification_id = n.id
          )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_admin_mark_notifications_read(p_ids UUID[] DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF public.is_admin() IS NOT TRUE THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;

    IF p_ids IS NOT NULL AND EXISTS (
        SELECT requested.id
        FROM UNNEST(p_ids) AS requested(id)
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.notifications n
            WHERE n.id = requested.id
              AND n.target_role = 'admin'
        )
    ) THEN
        RETURN FALSE;
    END IF;

    INSERT INTO public.admin_notification_reads (admin_id, notification_id)
    SELECT auth.uid(), n.id
    FROM public.notifications n
    WHERE n.target_role = 'admin'
      AND NOT n.is_read
      AND (p_ids IS NULL OR n.id = ANY(p_ids))
    ON CONFLICT (admin_id, notification_id) DO NOTHING;

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_admin_notifications_page(INTEGER, INTEGER, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_admin_unread_notification_count()
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_admin_mark_notifications_read(UUID[])
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_notifications_page(INTEGER, INTEGER, TEXT, TEXT, TEXT)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_admin_unread_notification_count()
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_admin_mark_notifications_read(UUID[])
    TO authenticated;
