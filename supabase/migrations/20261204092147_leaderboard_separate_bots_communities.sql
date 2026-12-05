BEGIN;
DROP FUNCTION IF EXISTS public.tx_leaderboard(text, text, integer);
CREATE FUNCTION public.tx_leaderboard(
    p_metric text DEFAULT 'votes',
    p_period text DEFAULT 'all',
    p_limit integer DEFAULT 10,
    p_kind text DEFAULT 'communities'
)
RETURNS TABLE(
    place bigint,
    id bigint,
    title text,
    username text,
    description text,
    category_id integer,
    category text,
    votes bigint,
    clicks bigint,
    metric_value bigint,
    created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF p_metric NOT IN ('votes', 'clicks') THEN
        RAISE EXCEPTION 'Неверный тип рейтинга' USING ERRCODE = 'TX004';
    END IF;
    IF p_period NOT IN ('all', '7d', '30d') THEN
        RAISE EXCEPTION 'Неверный период рейтинга' USING ERRCODE = 'TX004';
    END IF;
    IF p_kind NOT IN ('communities', 'bots') THEN
        RAISE EXCEPTION 'Неверный тип сообщества для рейтинга' USING ERRCODE = 'TX004';
    END IF;

    RETURN QUERY
    WITH vote_counts AS (
        SELECT v.community_id,
            count(*) FILTER (
                WHERE v.valid AND (
                    p_period = 'all'
                    OR v.created_at >= now() - CASE
                        WHEN p_period = '7d' THEN interval '7 days'
                        ELSE interval '30 days'
                    END
                )
            )::bigint AS period_votes
        FROM public.votes v
        GROUP BY v.community_id
    ),
    click_counts AS (
        SELECT ce.community_id,
            count(*) FILTER (
                WHERE p_period = 'all'
                    OR ce.created_at >= now() - CASE
                        WHEN p_period = '7d' THEN interval '7 days'
                        ELSE interval '30 days'
                    END
            )::bigint AS period_clicks
        FROM public.community_click_events ce
        GROUP BY ce.community_id
    ),
    base AS (
        SELECT
            m.id AS community_id,
            m.title AS community_title,
            m.username AS community_username,
            m.description AS community_description,
            m.category_id AS community_category_id,
            cat.title AS category_title,
            coalesce(vc.period_votes, 0)::bigint AS votes_count,
            coalesce(cc.period_clicks, 0)::bigint AS clicks_count,
            m.created_at AS community_created_at,
            m.approved_at
        FROM public.communities m
        LEFT JOIN public.categories cat ON cat.id = m.category_id
        LEFT JOIN vote_counts vc ON vc.community_id = m.id
        LEFT JOIN click_counts cc ON cc.community_id = m.id
        WHERE m.status = 'approved'
          AND m.deleted_at IS NULL
          AND (
            (p_kind = 'bots' AND m.kind = 'bot')
            OR (p_kind = 'communities' AND coalesce(m.kind, 'channel') <> 'bot')
          )
    ),
    ranked AS (
        SELECT
            row_number() OVER (
                ORDER BY
                    CASE WHEN p_metric = 'votes' THEN b.votes_count ELSE b.clicks_count END DESC,
                    b.votes_count DESC,
                    b.clicks_count DESC,
                    coalesce(b.approved_at, b.community_created_at) DESC,
                    b.community_id DESC
            )::bigint AS position,
            b.*,
            CASE WHEN p_metric = 'votes' THEN b.votes_count ELSE b.clicks_count END::bigint AS score
        FROM base b
    )
    SELECT
        r.position, r.community_id, r.community_title, r.community_username,
        r.community_description, r.community_category_id, r.category_title,
        r.votes_count, r.clicks_count, r.score, r.community_created_at
    FROM ranked r
    WHERE r.score > 0
    ORDER BY r.position
    LIMIT least(greatest(coalesce(p_limit, 10), 1), 10);
END;
$function$;

REVOKE ALL ON FUNCTION public.tx_leaderboard(text, text, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tx_leaderboard(text, text, integer, text) TO anon, authenticated, service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;