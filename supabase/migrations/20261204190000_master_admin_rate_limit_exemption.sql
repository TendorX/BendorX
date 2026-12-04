-- Exempt the active master administrator from API rate limits.
-- Regular users retain the existing limits. The role is read from profiles,
-- never from client-supplied request data.

CREATE OR REPLACE FUNCTION public.tx_rate_limit_consume(
    p_action text,
    p_actor bigint,
    p_limit integer,
    p_window_seconds integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_hits integer;
BEGIN
    IF p_action IS NULL
       OR p_action = ''
       OR p_actor IS NULL
       OR p_actor <= 0
       OR p_limit <= 0
       OR p_window_seconds <= 0
    THEN
        RAISE EXCEPTION 'Invalid rate limit parameters';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE tid = p_actor
          AND role = 'master_admin'
          AND COALESCE(banned, false) = false
    ) THEN
        RETURN;
    END IF;

    INSERT INTO public.api_rate_limits (
        action_key, actor_tid, window_started, hits
    )
    VALUES (p_action, p_actor, now(), 1)
    ON CONFLICT (action_key, actor_tid)
    DO UPDATE SET
        window_started = CASE
            WHEN public.api_rate_limits.window_started
                 + make_interval(secs => p_window_seconds) <= now()
            THEN now()
            ELSE public.api_rate_limits.window_started
        END,
        hits = CASE
            WHEN public.api_rate_limits.window_started
                 + make_interval(secs => p_window_seconds) <= now()
            THEN 1
            ELSE public.api_rate_limits.hits + 1
        END
    RETURNING hits INTO v_hits;

    IF v_hits > p_limit THEN
        RAISE EXCEPTION USING
            ERRCODE = 'TX429',
            MESSAGE = 'Слишком много действий. Попробуйте позже.';
    END IF;
END;
$function$;

-- Clear counters accumulated before the exemption was installed.
DELETE FROM public.api_rate_limits
WHERE actor_tid IN (
    SELECT tid
    FROM public.profiles
    WHERE role = 'master_admin'
      AND COALESCE(banned, false) = false
);
