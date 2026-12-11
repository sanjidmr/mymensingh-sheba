-- Retire News while preserving shared community posts, accounts, storage, and analytics.
-- Legacy News rows remain stored but are no longer readable or writable through app roles.

UPDATE public.profiles
SET role = 'customer'
WHERE role = 'news_editor';

ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('customer', 'admin'));

ALTER TABLE public.community_posts
    DROP CONSTRAINT IF EXISTS community_posts_kind_check;

ALTER TABLE public.community_posts
    DROP CONSTRAINT IF EXISTS community_posts_active_kind_check;

ALTER TABLE public.community_posts
    ADD CONSTRAINT community_posts_active_kind_check
    CHECK (kind IN ('job', 'buy_sell'))
    NOT VALID;

DO $$
DECLARE
    policy_record RECORD;
BEGIN
    FOR policy_record IN
        SELECT schemaname, tablename, policyname
        FROM pg_policies
        WHERE policyname LIKE 'News editors %'
          AND (
              (schemaname = 'public' AND tablename IN ('community_posts', 'site_media'))
              OR (schemaname = 'storage' AND tablename = 'objects')
          )
    LOOP
        EXECUTE format(
            'DROP POLICY %I ON %I.%I',
            policy_record.policyname,
            policy_record.schemaname,
            policy_record.tablename
        );
    END LOOP;
END;
$$;

DROP POLICY IF EXISTS "Approved community posts are public" ON public.community_posts;
CREATE POLICY "Approved community posts are public"
ON public.community_posts FOR SELECT
TO anon, authenticated
USING (status = 'approved' AND kind <> 'news');

DROP POLICY IF EXISTS "Authors read own posts" ON public.community_posts;
CREATE POLICY "Authors read own posts"
ON public.community_posts FOR SELECT
TO authenticated
USING (author_id = auth.uid() AND kind <> 'news');

DROP POLICY IF EXISTS "Authors create own posts" ON public.community_posts;
CREATE POLICY "Authors create own posts"
ON public.community_posts FOR INSERT
TO authenticated
WITH CHECK (
    author_id = auth.uid()
    AND kind IN ('job', 'buy_sell')
    AND status = 'pending'
);

DROP POLICY IF EXISTS "Authors update own posts" ON public.community_posts;
CREATE POLICY "Authors update own posts"
ON public.community_posts FOR UPDATE
TO authenticated
USING (author_id = auth.uid() AND kind <> 'news')
WITH CHECK (
    author_id = auth.uid()
    AND kind <> 'news'
    AND status = 'pending'
);

DROP POLICY IF EXISTS "Authors delete own posts" ON public.community_posts;
CREATE POLICY "Authors delete own posts"
ON public.community_posts FOR DELETE
TO authenticated
USING (author_id = auth.uid() AND kind <> 'news');

DROP POLICY IF EXISTS "Admins moderate community posts" ON public.community_posts;
CREATE POLICY "Admins moderate community posts"
ON public.community_posts FOR ALL
TO authenticated
USING (public.is_admin() AND kind <> 'news')
WITH CHECK (public.is_admin() AND kind <> 'news');

CREATE OR REPLACE FUNCTION public.community_posts_guard_moderation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.kind = 'news' THEN
        RAISE EXCEPTION 'This post type is no longer available'
            USING ERRCODE = '0A000';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.kind = 'news' THEN
        RAISE EXCEPTION 'This post type is no longer available'
            USING ERRCODE = '0A000';
    END IF;

    IF auth.uid() IS NULL OR public.is_admin() THEN
        IF TG_OP = 'INSERT' THEN
            NEW.marketplace_status := CASE
                WHEN NEW.kind = 'buy_sell' THEN COALESCE(NEW.marketplace_status, 'available')
                ELSE NULL
            END;
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        NEW.author_id := auth.uid();
        NEW.status := 'pending';
        NEW.is_featured := FALSE;
        NEW.published_at := NULL;
        NEW.rejection_reason := NULL;
        NEW.marketplace_status := CASE WHEN NEW.kind = 'buy_sell' THEN 'available' ELSE NULL END;
    ELSE
        IF OLD.kind = 'buy_sell'
           AND OLD.status = 'approved'
           AND NEW.status = OLD.status
           AND NEW.author_id = OLD.author_id
           AND NEW.kind = OLD.kind
           AND NEW.marketplace_status IN ('available', 'sold', 'closed')
           AND (to_jsonb(NEW) - 'marketplace_status' - 'updated_at')
               = (to_jsonb(OLD) - 'marketplace_status' - 'updated_at') THEN
            RETURN NEW;
        END IF;

        NEW.author_id := OLD.author_id;
        NEW.status := 'pending';
        NEW.is_featured := OLD.is_featured;
        NEW.published_at := OLD.published_at;
        NEW.rejection_reason := OLD.rejection_reason;
        NEW.marketplace_status := OLD.marketplace_status;
    END IF;
    RETURN NEW;
END;
$$;

DROP FUNCTION IF EXISTS public.get_news_editor_analytics();
DROP FUNCTION IF EXISTS public.get_news_analytics(DATE, DATE);
DROP FUNCTION IF EXISTS public.fn_news_post_views();
DROP FUNCTION IF EXISTS public.can_publish_news();
DROP FUNCTION IF EXISTS public.is_active_news_editor();
DROP TABLE IF EXISTS public.news_editor_settings;

CREATE OR REPLACE FUNCTION public.fn_my_posts()
RETURNS SETOF public.community_posts
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT p.*
    FROM public.community_posts p
    WHERE p.author_id = auth.uid()
      AND p.kind <> 'news'
    ORDER BY p.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.fn_my_post_by_id(p_id UUID)
RETURNS SETOF public.community_posts
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT p.*
    FROM public.community_posts p
    WHERE p.id = p_id
      AND p.author_id = auth.uid()
      AND p.kind <> 'news';
$$;

CREATE OR REPLACE FUNCTION public.fn_my_post_by_slug(p_kind TEXT, p_slug TEXT)
RETURNS SETOF public.community_posts
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT p.*
    FROM public.community_posts p
    WHERE p.kind = p_kind
      AND p.kind <> 'news'
      AND p.slug = p_slug
      AND p.author_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.fn_admin_posts()
RETURNS SETOF public.community_posts
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
    SELECT p.*
    FROM public.community_posts p
    WHERE public.is_admin()
      AND p.kind <> 'news';
$$;

UPDATE public.contact_messages
SET subject = 'general'
WHERE subject = 'news_submission';

ALTER TABLE public.contact_messages
    DROP CONSTRAINT IF EXISTS contact_messages_subject_check;

ALTER TABLE public.contact_messages
    ADD CONSTRAINT contact_messages_subject_check
    CHECK (
        subject IN (
            'general',
            'service_info',
            'post_service',
            'correction',
            'complaint',
            'partnership',
            'other'
        )
    );

CREATE OR REPLACE VIEW public.site_events_eligible
WITH (security_barrier = TRUE)
AS
SELECT *
FROM public.site_events
WHERE traffic_class IN ('guest', 'authenticated')
  AND (category IS NULL OR category <> 'news')
  AND (path IS NULL OR path !~ '^/news(/|$)');

REVOKE ALL ON public.site_events_eligible FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
    function_definition TEXT;
    updated_definition TEXT;
BEGIN
    SELECT pg_get_functiondef('public.fn_my_post_views()'::regprocedure)
      INTO function_definition;
    function_definition := replace(function_definition, E'\r\n', E'\n');
    updated_definition := function_definition;
    IF position('AND p.kind <> ''news''' IN updated_definition) = 0 THEN
        updated_definition := replace(
            updated_definition,
            'AND p.author_id = auth.uid()',
            'AND p.author_id = auth.uid()' || E'\n      AND p.kind <> ''news'''
        );
    END IF;
    IF position('AND p.kind <> ''news''' IN updated_definition) = 0 THEN
        RAISE EXCEPTION 'Could not exclude legacy posts from owner view counts';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;

    SELECT pg_get_functiondef(
        'public.fn_admin_approval_queue(INTEGER, INTEGER)'::regprocedure
    ) INTO function_definition;
    function_definition := replace(function_definition, E'\r\n', E'\n');
    updated_definition := function_definition;
    IF position('p.kind <> ''news''' IN updated_definition) = 0 THEN
        updated_definition := replace(
            updated_definition,
            'WHERE p.status = ''pending''',
            'WHERE p.status = ''pending'' AND p.kind <> ''news'''
        );
    END IF;
    IF position('p.kind <> ''news''' IN updated_definition) = 0 THEN
        RAISE EXCEPTION 'Could not exclude legacy posts from admin approvals';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;

    SELECT pg_get_functiondef(
        'public.get_website_business_analytics(DATE, DATE)'::regprocedure
    ) INTO function_definition;
    function_definition := replace(function_definition, E'\r\n', E'\n');
    updated_definition := function_definition;
    updated_definition := replace(
        updated_definition,
        'FROM public.community_posts p' ||
        E'\n                WHERE p.created_at >= v_from AND p.created_at < v_to',
        'FROM public.community_posts p' ||
        E'\n                WHERE p.kind <> ''news''' ||
        E'\n                  AND p.created_at >= v_from AND p.created_at < v_to'
    );
    updated_definition := replace(
        updated_definition,
        'FROM public.community_posts p' ||
        E'\n                WHERE p.published_at >= v_from AND p.published_at < v_to',
        'FROM public.community_posts p' ||
        E'\n                WHERE p.kind <> ''news''' ||
        E'\n                  AND p.published_at >= v_from AND p.published_at < v_to'
    );
    updated_definition := replace(
        updated_definition,
        'FROM public.community_posts p' ||
        E'\n                WHERE p.status = ''pending''' ||
        E'\n                  AND p.created_at >= v_from AND p.created_at < v_to',
        'FROM public.community_posts p' ||
        E'\n                WHERE p.status = ''pending''' ||
        E'\n                  AND p.kind <> ''news''' ||
        E'\n                  AND p.created_at >= v_from AND p.created_at < v_to'
    );
    updated_definition := replace(
        updated_definition,
        'FROM public.community_posts p' || E'\n                GROUP BY p.kind, p.status',
        'FROM public.community_posts p' ||
        E'\n                WHERE p.kind <> ''news''' ||
        E'\n                GROUP BY p.kind, p.status'
    );
    updated_definition := replace(
        updated_definition,
        'FROM public.community_posts p' || E'\n                GROUP BY p.kind',
        'FROM public.community_posts p' ||
        E'\n                WHERE p.kind <> ''news''' ||
        E'\n                GROUP BY p.kind'
    );
    IF position(
           'WHERE p.kind <> ''news''' ||
           E'\n                  AND p.created_at >= v_from AND p.created_at < v_to',
           updated_definition
       ) = 0
       OR position(
           'WHERE p.kind <> ''news''' ||
           E'\n                  AND p.published_at >= v_from AND p.published_at < v_to',
           updated_definition
       ) = 0
       OR position(
           'AND p.kind <> ''news''' ||
           E'\n                  AND p.created_at >= v_from AND p.created_at < v_to',
           updated_definition
       ) = 0
       OR position(
           'WHERE p.kind <> ''news''' ||
           E'\n                GROUP BY p.kind, p.status',
           updated_definition
       ) = 0
       OR position(
           'WHERE p.kind <> ''news''' ||
           E'\n                GROUP BY p.kind',
           updated_definition
       ) = 0 THEN
        RAISE EXCEPTION 'Could not exclude legacy posts from website business analytics';
    END IF;
       IF updated_definition <> function_definition THEN
           EXECUTE updated_definition;
       END IF;

    SELECT pg_get_functiondef('public.get_admin_dashboard_stats()'::regprocedure)
      INTO function_definition;
    function_definition := replace(function_definition, E'\r\n', E'\n');
    updated_definition := function_definition;
    updated_definition := replace(
        updated_definition,
        '(SELECT count(*) FROM public.community_posts)',
        '(SELECT count(*) FROM public.community_posts WHERE kind <> ''news'')'
    );
    updated_definition := replace(
        updated_definition,
        '(SELECT count(*) FROM public.community_posts WHERE status = ''pending'')',
        '(SELECT count(*) FROM public.community_posts WHERE status = ''pending'' AND kind <> ''news'')'
    );
    updated_definition := replace(
        updated_definition,
        '(SELECT count(*) FROM public.community_posts WHERE status = ''approved'')',
        '(SELECT count(*) FROM public.community_posts WHERE status = ''approved'' AND kind <> ''news'')'
    );
    updated_definition := replace(
        updated_definition,
        '(SELECT count(*) FROM public.community_posts WHERE status = ''rejected'')',
        '(SELECT count(*) FROM public.community_posts WHERE status = ''rejected'' AND kind <> ''news'')'
    );
    updated_definition := replace(
        updated_definition,
        '(SELECT count(*) FROM public.community_posts WHERE is_featured = TRUE)',
        '(SELECT count(*) FROM public.community_posts WHERE is_featured = TRUE AND kind <> ''news'')'
    );
    IF (position('(SELECT count(*) FROM public.community_posts)' IN function_definition) = 0
        AND position('(SELECT count(*) FROM public.community_posts WHERE kind <> ''news'')' IN function_definition) = 0)
       OR (position('(SELECT count(*) FROM public.community_posts WHERE status = ''pending'')' IN function_definition) = 0
           AND position('(SELECT count(*) FROM public.community_posts WHERE status = ''pending'' AND kind <> ''news'')' IN function_definition) = 0)
       OR (position('(SELECT count(*) FROM public.community_posts WHERE status = ''approved'')' IN function_definition) = 0
           AND position('(SELECT count(*) FROM public.community_posts WHERE status = ''approved'' AND kind <> ''news'')' IN function_definition) = 0)
       OR (position('(SELECT count(*) FROM public.community_posts WHERE status = ''rejected'')' IN function_definition) = 0
           AND position('(SELECT count(*) FROM public.community_posts WHERE status = ''rejected'' AND kind <> ''news'')' IN function_definition) = 0)
       OR (position('(SELECT count(*) FROM public.community_posts WHERE is_featured = TRUE)' IN function_definition) = 0
           AND position('(SELECT count(*) FROM public.community_posts WHERE is_featured = TRUE AND kind <> ''news'')' IN function_definition) = 0) THEN
        RAISE EXCEPTION 'Could not update all shared post dashboard counts';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;

    SELECT pg_get_functiondef('public.get_admin_analytics(DATE, DATE)'::regprocedure)
      INTO function_definition;
    function_definition := replace(function_definition, E'\r\n', E'\n');
    updated_definition := replace(
        function_definition,
        'FROM public.community_posts' || E'\n                WHERE created_at >= range_start AND created_at < range_end',
        'FROM public.community_posts' || E'\n                WHERE kind <> ''news''' ||
        E'\n                  AND created_at >= range_start AND created_at < range_end'
    );
    IF position('WHERE kind <> ''news''' IN updated_definition) = 0 THEN
        RAISE EXCEPTION 'Could not exclude legacy posts from admin analytics';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;

    SELECT pg_get_functiondef('public.get_admin_recent_activity(INT)'::regprocedure)
      INTO function_definition;
    function_definition := replace(function_definition, E'\r\n', E'\n');
    updated_definition := replace(
        function_definition,
        $old$                       WHEN 'news' THEN 'খবর'
                       WHEN 'job' THEN 'চাকরির বিজ্ঞাপন'$old$,
        $new$                       WHEN 'job' THEN 'চাকরির বিজ্ঞাপন'$new$
    );
    IF position('WHERE p.status = ''pending'' AND p.kind <> ''news''' IN updated_definition) = 0 THEN
        updated_definition := replace(
            updated_definition,
            'WHERE p.status = ''pending''',
            'WHERE p.status = ''pending'' AND p.kind <> ''news'''
        );
    END IF;
    IF position('WHERE p.status = ''approved'' AND p.published_at IS NOT NULL AND p.kind <> ''news''' IN updated_definition) = 0 THEN
        updated_definition := replace(
            updated_definition,
            'WHERE p.status = ''approved'' AND p.published_at IS NOT NULL',
            'WHERE p.status = ''approved'' AND p.published_at IS NOT NULL AND p.kind <> ''news'''
        );
    END IF;
    IF position('WHERE p.status = ''rejected'' AND p.kind <> ''news''' IN updated_definition) = 0 THEN
        updated_definition := replace(
            updated_definition,
            'WHERE p.status = ''rejected''',
            'WHERE p.status = ''rejected'' AND p.kind <> ''news'''
        );
    END IF;
    updated_definition := replace(
        updated_definition,
        'কেনাবেচা/খবর/চাকরি পোস্ট',
        'কেনাবেচা/চাকরি পোস্ট'
    );
    IF position('WHERE p.status = ''pending'' AND p.kind <> ''news''' IN updated_definition) = 0
       OR position('WHERE p.status = ''approved'' AND p.published_at IS NOT NULL AND p.kind <> ''news''' IN updated_definition) = 0
       OR position('WHERE p.status = ''rejected'' AND p.kind <> ''news''' IN updated_definition) = 0 THEN
        RAISE EXCEPTION 'Could not update the admin activity feed';
    END IF;
    IF position($news$WHEN 'news'$news$ IN updated_definition) > 0
       OR position('কেনাবেচা/খবর/চাকরি পোস্ট' IN updated_definition) > 0 THEN
        RAISE EXCEPTION 'News label remains in the admin activity feed';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;

    SELECT pg_get_functiondef('public.fn_admin_engagement_analytics(TEXT)'::regprocedure)
      INTO function_definition;
    function_definition := replace(function_definition, E'\r\n', E'\n');
    updated_definition := replace(
        function_definition,
        $old$        'news', 'job', 'buy_sell', 'posts'$old$,
        $new$        'job', 'buy_sell', 'posts'$new$
    );
    updated_definition := replace(
        updated_definition,
        $old$        WHEN 'news' THEN
            v_paths := ARRAY['/news'];
$old$,
        ''
    );
    updated_definition := replace(
        updated_definition,
        $old$            v_paths := ARRAY['/news', '/jobs', '/buy-sell'];$old$,
        $new$            v_paths := ARRAY['/jobs', '/buy-sell'];$new$
    );
    updated_definition := replace(
        updated_definition,
        $old$        v_categories := ARRAY['news', 'job', 'buy_sell'];$old$,
        $new$        v_categories := ARRAY['job', 'buy_sell'];$new$
    );
    IF strpos(updated_definition, '/news') > 0 OR
       position($news$'news'$news$ IN updated_definition) > 0 THEN
        RAISE EXCEPTION 'News analytics scope remains active';
    END IF;
    IF updated_definition <> function_definition THEN
        EXECUTE updated_definition;
    END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
