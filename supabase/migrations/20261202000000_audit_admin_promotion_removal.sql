-- Keep promotion removal, its audit record, and staff authorization in one transaction.
begin;

CREATE OR REPLACE FUNCTION public.tx_admin_remove_promotion(
  p_actor bigint,
  p_promotion_id bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_promotion public.promotions%ROWTYPE;
BEGIN
  SELECT * INTO v_actor
  FROM public.profiles
  WHERE tid = p_actor
    AND role IN ('master_admin', 'admin')
    AND NOT banned
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Недостаточно прав' USING ERRCODE = 'TX403';
  END IF;

  SELECT * INTO v_promotion
  FROM public.promotions
  WHERE id = p_promotion_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Размещение уже удалено' USING ERRCODE = 'TX410';
  END IF;

  INSERT INTO public.audit_log(actor_tid, action, target, details)
  VALUES (
    p_actor,
    'promotion_removed',
    'promotion:' || v_promotion.id,
    jsonb_build_object(
      'promotion_id', v_promotion.id,
      'community_id', v_promotion.community_id,
      'telegram_user_id', v_promotion.telegram_user_id,
      'status', v_promotion.status,
      'duration_days', v_promotion.duration_days,
      'stars_amount', v_promotion.stars_amount,
      'telegram_payment_charge_id', v_promotion.telegram_payment_charge_id,
      'slot_number', v_promotion.slot_number,
      'channel_title', v_promotion.channel_title
    )
  );

  DELETE FROM public.promotions
  WHERE id = v_promotion.id;

  RETURN jsonb_build_object(
    'id', v_promotion.id,
    'channel_avatar_path', v_promotion.channel_avatar_path,
    'community_id', v_promotion.community_id,
    'status', v_promotion.status,
    'stars_amount', v_promotion.stars_amount
  );
END;
$function$;


CREATE OR REPLACE FUNCTION public.tx_admin_create_promotion(
  p_actor bigint,
  p_community_id bigint,
  p_duration_days integer,
  p_allow_paid_replacement boolean,
  p_invoice_payload text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_community public.communities%ROWTYPE;
  v_promotion public.promotions%ROWTYPE;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_actor
  FROM public.profiles
  WHERE tid = p_actor
    AND role IN ('master_admin', 'admin')
    AND NOT banned
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Добавлять баннеры могут только администраторы.' USING ERRCODE = 'TX403';
  END IF;

  IF p_duration_days NOT IN (0, 1, 3, 7)
     OR p_invoice_payload IS NULL
     OR p_invoice_payload !~ '^bendorx_admin_manual_[A-Za-z0-9-]{20,80}(bigint, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tx_admin_remove_promotion(bigint, bigint)
  TO service_role;

notify pgrst, 'reload schema';
commit;
 THEN
    RAISE EXCEPTION 'Некорректные параметры административного размещения.' USING ERRCODE = 'TX400';
  END IF;

  SELECT * INTO v_community
  FROM public.communities
  WHERE id = p_community_id
    AND status = 'approved'
    AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Можно добавить только одобренное и активное сообщество.' USING ERRCODE = 'TX404';
  END IF;

  BEGIN
    INSERT INTO public.promotions (
      community_id, telegram_user_id, duration_days, stars_amount,
      invoice_payload, status, allow_paid_replacement,
      paid_at, starts_at, ends_at
    ) VALUES (
      p_community_id, p_actor, p_duration_days, 0,
      p_invoice_payload, 'active', coalesce(p_allow_paid_replacement, false),
      v_now, v_now,
      CASE WHEN p_duration_days = 0 THEN NULL
        ELSE v_now + make_interval(days => p_duration_days) END
    )
    RETURNING * INTO v_promotion;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'PROMOTION_ADMIN_SLOT_OCCUPIED' THEN
      RAISE EXCEPTION 'Четвёртая позиция уже занята рекламой. Освободите её, чтобы добавить админский баннер.' USING ERRCODE = 'TX409';
    ELSIF SQLERRM = 'PROMOTION_SLOTS_FULL' THEN
      RAISE EXCEPTION 'Все пять рекламных мест заняты.' USING ERRCODE = 'TX409';
    END IF;
    RAISE;
  END;

  INSERT INTO public.audit_log(actor_tid, action, target, details)
  VALUES (
    p_actor, 'promotion_created', 'promotion:' || v_promotion.id,
    jsonb_build_object(
      'promotion_id', v_promotion.id,
      'community_id', p_community_id,
      'community_title', v_community.title,
      'duration_days', p_duration_days,
      'allow_paid_replacement', coalesce(p_allow_paid_replacement, false),
      'slot_number', v_promotion.slot_number,
      'admin_manual', true
    )
  );

  RETURN jsonb_build_object('id', v_promotion.id, 'slot_number', v_promotion.slot_number);
END;
$function$;

CREATE OR REPLACE FUNCTION public.tx_admin_update_promotion(
  p_actor bigint,
  p_promotion_id bigint,
  p_expected_duration_days integer,
  p_expected_ends_at timestamptz,
  p_next_duration_days integer,
  p_next_ends_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_promotion public.promotions%ROWTYPE;
BEGIN
  SELECT * INTO v_actor
  FROM public.profiles
  WHERE tid = p_actor
    AND role IN ('master_admin', 'admin')
    AND NOT banned
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Редактировать баннеры могут только администраторы.' USING ERRCODE = 'TX403';
  END IF;

  SELECT * INTO v_promotion
  FROM public.promotions
  WHERE id = p_promotion_id
  FOR UPDATE;
  IF NOT FOUND OR v_promotion.status <> 'active' THEN
    RAISE EXCEPTION 'Активное размещение не найдено.' USING ERRCODE = 'TX410';
  END IF;

  IF v_promotion.duration_days IS DISTINCT FROM p_expected_duration_days
     OR v_promotion.ends_at IS DISTINCT FROM p_expected_ends_at THEN
    RAISE EXCEPTION 'Размещение уже завершилось или было изменено. Обновите список.' USING ERRCODE = 'TX409';
  END IF;

  IF p_next_duration_days IS NULL OR p_next_duration_days < 0 OR p_next_duration_days > 3650
     OR (p_next_duration_days = 0 AND p_next_ends_at IS NOT NULL)
     OR (p_next_duration_days > 0 AND (p_next_ends_at IS NULL OR p_next_ends_at <= now())) THEN
    RAISE EXCEPTION 'Некорректный новый срок размещения.' USING ERRCODE = 'TX400';
  END IF;

  UPDATE public.promotions
  SET duration_days = p_next_duration_days,
      ends_at = p_next_ends_at
  WHERE id = v_promotion.id;

  INSERT INTO public.audit_log(actor_tid, action, target, details)
  VALUES (
    p_actor, 'promotion_updated', 'promotion:' || v_promotion.id,
    jsonb_build_object(
      'promotion_id', v_promotion.id,
      'community_id', v_promotion.community_id,
      'old_duration_days', v_promotion.duration_days,
      'new_duration_days', p_next_duration_days,
      'old_ends_at', v_promotion.ends_at,
      'new_ends_at', p_next_ends_at,
      'slot_number', v_promotion.slot_number
    )
  );

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.tx_admin_create_promotion(bigint, bigint, integer, boolean, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tx_admin_create_promotion(bigint, bigint, integer, boolean, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.tx_admin_update_promotion(bigint, bigint, integer, timestamptz, integer, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tx_admin_update_promotion(bigint, bigint, integer, timestamptz, integer, timestamptz)
  TO service_role;

REVOKE ALL ON FUNCTION public.tx_admin_remove_promotion(bigint, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tx_admin_remove_promotion(bigint, bigint)
  TO service_role;

notify pgrst, 'reload schema';
commit;
