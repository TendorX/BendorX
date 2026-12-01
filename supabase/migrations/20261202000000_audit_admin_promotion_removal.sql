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

REVOKE ALL ON FUNCTION public.tx_admin_remove_promotion(bigint, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tx_admin_remove_promotion(bigint, bigint)
  TO service_role;

notify pgrst, 'reload schema';
commit;
