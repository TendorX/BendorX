-- Serialize vote mutations with account bans and community status changes.
-- Lock order is profile -> community, matching administrative lifecycle actions.
BEGIN;

CREATE OR REPLACE FUNCTION public.tx_vote(
  p_tid bigint,
  p_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_tid bigint;
  v_community public.communities%ROWTYPE;
  v_valid boolean;
  v_existing boolean;
  v_limit integer;
  v_count integer;
  v_added boolean := false;
BEGIN
  SELECT p.tid
  INTO v_actor_tid
  FROM public.profiles p
  WHERE p.tid = p_tid
    AND NOT p.banned
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Аккаунт ограничен'
      USING ERRCODE = 'TX001';
  END IF;

  SELECT *
  INTO v_community
  FROM public.communities c
  WHERE c.id = p_id
    AND c.status = 'approved'
    AND c.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Сообщество недоступно'
      USING ERRCODE = 'TX002';
  END IF;

  IF v_community.owner_tid = p_tid THEN
    RAISE EXCEPTION 'Нельзя голосовать за своё сообщество'
      USING ERRCODE = 'TX003';
  END IF;

  SELECT COALESCE((s.value #>> '{}')::integer, 30)
  INTO v_limit
  FROM public.settings s
  WHERE s.key = 'votes_per_hour';

  v_limit := COALESCE(v_limit, 30);

  SELECT v.valid
  INTO v_valid
  FROM public.votes v
  WHERE v.community_id = p_id
    AND v.tid = p_tid
  FOR UPDATE;

  v_existing := FOUND;

  IF v_existing AND v_valid THEN
    RETURN jsonb_build_object(
      'added', false,
      'votes', (
        SELECT count(*)
        FROM public.votes
        WHERE community_id = p_id
          AND valid = true
      )
    );
  END IF;

  SELECT count(*)
  INTO v_count
  FROM public.votes v
  WHERE v.tid = p_tid
    AND v.created_at > now() - interval '1 hour'
    AND NOT (v.community_id = p_id AND v.tid = p_tid);

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'Слишком много голосов за час, попробуйте позже'
      USING ERRCODE = 'TX004';
  END IF;

  IF v_existing THEN
    PERFORM public.tx_rate_limit_consume(
      'vote',
      p_tid,
      30,
      3600
    );

    UPDATE public.votes
    SET valid = true,
        cancel_reason = NULL,
        created_at = now()
    WHERE community_id = p_id
      AND tid = p_tid;

    v_added := true;
  ELSE
    INSERT INTO public.votes (community_id, tid)
    VALUES (p_id, p_tid)
    ON CONFLICT (community_id, tid) DO NOTHING;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_added := v_count > 0;
  END IF;

  IF v_added THEN
    INSERT INTO public.notifications (tid, title, body)
    VALUES (
      v_community.owner_tid,
      'Новый голос',
      v_community.title
    );
  END IF;

  RETURN jsonb_build_object(
    'added', v_added,
    'votes', (
      SELECT count(*)
      FROM public.votes
      WHERE community_id = p_id
        AND valid = true
    )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.tx_unvote(
  p_tid bigint,
  p_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_tid bigint;
  v_community_id bigint;
  v_removed boolean := false;
BEGIN
  SELECT p.tid
  INTO v_actor_tid
  FROM public.profiles p
  WHERE p.tid = p_tid
    AND NOT p.banned
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Аккаунт ограничен'
      USING ERRCODE = 'TX001';
  END IF;

  SELECT c.id
  INTO v_community_id
  FROM public.communities c
  WHERE c.id = p_id
    AND c.status = 'approved'
    AND c.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Сообщество недоступно'
      USING ERRCODE = 'TX002';
  END IF;

  UPDATE public.votes
  SET valid = false,
      cancel_reason = 'user_unvote'
  WHERE community_id = p_id
    AND tid = p_tid
    AND valid = true;

  v_removed := FOUND;

  RETURN jsonb_build_object(
    'removed', v_removed,
    'votes', (
      SELECT count(*)
      FROM public.votes
      WHERE community_id = p_id
        AND valid = true
    )
  );
END;
$function$;

COMMIT;
