-- Keep favorite toggles consistent with account bans and community lifecycle changes.
-- Lock order matches tx_vote/tx_unvote: profile -> community.
BEGIN;

CREATE OR REPLACE FUNCTION public.tx_fav(
  p_tid bigint,
  p_id bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_tid bigint;
  v_community_id bigint;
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

  DELETE FROM public.favorites
  WHERE tid = p_tid
    AND community_id = p_id;

  IF FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.favorites (community_id, tid)
  VALUES (p_id, p_tid)
  ON CONFLICT (community_id, tid) DO NOTHING;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$function$;

COMMIT;
